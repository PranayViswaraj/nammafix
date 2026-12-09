"""The data gateway the web app uses: RLS is enforced, identifiers are validated, secrets are unreachable."""
import io

import pytest

from .conftest import make_user, sql

D = "/api/v1/data"


def q(client, h, **body):
    return client.post(f"{D}/query", headers=h or {}, json=body)


@pytest.fixture(scope="module")
def users(client):
    return make_user(client, "gwa"), make_user(client, "gwb")


@pytest.fixture(scope="module")
def area():
    sql("update public.service_areas set enabled = true where id = (select id from public.service_areas limit 1)")
    return sql("select id::text from public.service_areas where enabled limit 1")[0][0]


def test_public_catalogue_readable_without_login(client):
    r = q(client, None, table="service_categories", select="*", order=[{"col": "sort_order", "asc": True}])
    assert r.status_code == 200 and isinstance(r.json()["data"], list)


def test_secret_tables_unreachable(client, users):
    for t in ("app_credentials", "app_refresh_tokens", "idempotency_keys", "pg_authid", "auth.users"):
        assert q(client, users[0]["h"], table=t).status_code == 404


def test_write_requires_login_and_filter(client, users, area):
    assert q(client, None, table="customer_addresses", op="insert", values={"line1": "x"}).status_code == 403
    assert q(client, None, table="customer_addresses", op="delete", filters=[{"col": "label", "op": "eq", "val": "x"}]).status_code == 401
    assert q(client, users[0]["h"], table="customer_addresses", op="delete").status_code == 400
    assert q(client, users[0]["h"], table="customer_addresses", op="update", values={"label": "x"}).status_code == 400


def test_identifier_injection_rejected(client, users):
    h = users[0]["h"]
    assert q(client, h, table="profiles", select="id; drop table profiles").status_code == 400
    assert q(client, h, table="profiles", filters=[{"col": "id) or (1=1", "op": "eq", "val": "x"}]).status_code == 400
    assert q(client, h, table="profiles", order=[{"col": "id; --", "asc": True}]).status_code == 400
    assert sql("select count(*) from public.profiles")[0][0] >= 2


def test_address_crud_embed_and_isolation(client, users, area):
    a, b = users
    r = q(client, a["h"], table="customer_addresses", op="insert", returning=True, select="id",
          values={"user_id": a["id"], "label": "Home", "line1": "12 Test Street", "area_id": area})
    assert r.status_code == 200, r.text
    aid = r.json()["data"][0]["id"]
    # embedded many-to-one relation resolves through the foreign key
    r = q(client, a["h"], table="customer_addresses", select="*, service_areas(locality)", filters=[{"col": "id", "op": "eq", "val": aid}])
    row = r.json()["data"][0]
    assert row["line1"] == "12 Test Street" and row["service_areas"]["locality"]
    # RLS: another customer sees nothing and cannot edit or delete it
    assert q(client, b["h"], table="customer_addresses", select="id").json()["data"] == []
    assert q(client, b["h"], table="customer_addresses", op="delete", filters=[{"col": "id", "op": "eq", "val": aid}]).json()["affected"] == 0
    # and cannot insert a row owned by someone else
    r = q(client, b["h"], table="customer_addresses", op="insert", values={"user_id": a["id"], "line1": "hack", "area_id": area})
    assert r.status_code == 403
    # owner can delete
    assert q(client, a["h"], table="customer_addresses", op="delete", filters=[{"col": "id", "op": "eq", "val": aid}]).json()["affected"] == 1


def test_count_head_and_in_filter(client, users):
    r = q(client, users[0]["h"], table="notifications", select="id", count=True, head=True, filters=[{"col": "read_at", "op": "is", "val": None}])
    assert r.status_code == 200 and r.json()["count"] >= 0 and r.json()["data"] is None
    r = q(client, users[0]["h"], table="profiles", select="id", filters=[{"col": "id", "op": "in", "val": [users[0]["id"], users[1]["id"]]}])
    assert [x["id"] for x in r.json()["data"]] == [users[0]["id"]]  # RLS hides the other profile


def test_customer_cannot_grant_themselves_a_role(client, users):
    r = q(client, users[0]["h"], table="user_roles", op="insert", values={"user_id": users[0]["id"], "role": "ADMIN"})
    assert r.status_code in (403, 422)
    assert sql("select count(*) from public.user_roles where user_id=%s and role='ADMIN'", users[0]["id"])[0][0] == 0


def test_rpc_runs_business_rules(client, users):
    assert client.post(f"{D}/rpc/public_stats", json={}).status_code == 200
    assert client.post(f"{D}/rpc/admin_readiness", headers=users[0]["h"], json={}).status_code in (400, 403)
    assert client.post(f"{D}/rpc/app_x;drop", json={}).status_code in (400, 404, 422)


def test_files_upload_sign_and_isolation(client, users):
    a, b = users
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    path = f"{a['id']}/t1.png"
    ok = client.post("/api/v1/files/upload", headers=a["h"], data={"bucket": "booking-photos", "path": path}, files={"file": ("x.png", io.BytesIO(png), "image/png")})
    assert ok.status_code == 201, ok.text
    # cannot write into another user's folder, cannot upload a non-image disguised by name
    assert client.post("/api/v1/files/upload", headers=b["h"], data={"bucket": "booking-photos", "path": path}, files={"file": ("x.png", io.BytesIO(png), "image/png")}).status_code == 403
    assert client.post("/api/v1/files/upload", headers=a["h"], data={"bucket": "booking-photos", "path": f"{a['id']}/e.png"}, files={"file": ("e.png", io.BytesIO(b"<script>alert(1)</script>"), "image/png")}).status_code == 415
    assert client.post("/api/v1/files/upload", headers=a["h"], data={"bucket": "booking-photos", "path": f"{a['id']}/../x.png"}, files={"file": ("x.png", io.BytesIO(png), "image/png")}).status_code == 400
    s = client.post("/api/v1/files/sign", headers=a["h"], json={"bucket": "booking-photos", "paths": [path]}).json()["data"][0]["url"]
    assert client.get(s).content == png
    assert client.get(s.replace("sig=", "sig=0")).status_code == 403
    assert client.post("/api/v1/files/sign", headers=b["h"], json={"bucket": "booking-photos", "paths": [path]}).json()["data"][0]["url"] is None
