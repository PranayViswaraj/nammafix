"""Personal details, unique public id, Google sign-in (token verification mocked), password reset (mailer mocked)."""
from datetime import date

import pytest

from app import mailer
from app.routers import auth as auth_router
from .conftest import PW, make_user, sql

A = "/api/v1/auth"


def reg(client, email, **extra):
    return client.post(f"{A}/register", json={"email": email, "password": PW, "full_name": "Asha Rao", **extra})


def test_profile_fields_public_id_and_age(client):
    r = reg(client, "pf1@testmail.dev", phone="9876543210", date_of_birth="1995-04-20", gender="FEMALE"); assert r.status_code == 201, r.text
    h = {"Authorization": "Bearer " + r.json()["access_token"]}
    me = client.get(f"{A}/me", headers=h).json()
    assert me["profile"]["public_id"].startswith("NF-") and len(me["profile"]["public_id"]) == 11
    assert me["profile"]["date_of_birth"] == "1995-04-20" and me["profile"]["gender"] == "FEMALE"
    assert me["profile"]["age"] == date.today().year - 1995 - ((date.today().month, date.today().day) < (4, 20))
    assert me["completeness"]["fields"] == {"name": True, "phone": True, "date_of_birth": True, "address": False} and me["completeness"]["percent"] == 75
    # ids are unique per account
    r2 = reg(client, "pf2@testmail.dev"); h2 = {"Authorization": "Bearer " + r2.json()["access_token"]}
    assert client.get(f"{A}/me", headers=h2).json()["profile"]["public_id"] != me["profile"]["public_id"]
    # the id cannot be changed, not even directly through the data gateway
    q = client.post("/api/v1/data/query", headers=h, json={"table": "profiles", "op": "update", "values": {"public_id": "NF-HACKHACK"}, "filters": [{"col": "id", "op": "eq", "val": me["id"]}]})
    assert q.status_code == 400 and "cannot be changed" in q.text.lower()
    assert client.patch(f"{A}/me", headers=h, json={"gender": "OTHER", "date_of_birth": "1990-01-01"}).json()["profile"]["gender"] == "OTHER"


def test_under_18_and_bad_values_rejected(client):
    young = date.today().replace(year=date.today().year - 17).isoformat()
    assert reg(client, "pf3@testmail.dev", date_of_birth=young).status_code == 422
    assert reg(client, "pf4@testmail.dev", gender="robot").status_code == 422
    assert reg(client, "pf5@testmail.dev", date_of_birth="1800-01-01").status_code == 422
    u = make_user(client, "pf6")
    assert client.patch(f"{A}/me", headers=u["h"], json={"date_of_birth": young}).status_code == 422
    # the database enforces the same rule even if the API were bypassed
    with pytest.raises(Exception):
        sql("update public.profiles set date_of_birth = %s where id = %s", young, u["id"])


def test_google_signin_creates_and_links(client, monkeypatch):
    monkeypatch.setattr(auth_router, "_verify_google", lambda cred: {"sub": "g-123", "email": "Gia@testmail.dev", "email_verified": True, "name": "Gia Google"})
    r = client.post(f"{A}/google", json={"credential": "x" * 30}); assert r.status_code == 200, r.text
    h = {"Authorization": "Bearer " + r.json()["access_token"]}; me = client.get(f"{A}/me", headers=h).json()
    assert me["email"] == "gia@testmail.dev" and me["profile"]["auth_provider"] == "google" and me["profile"]["public_id"].startswith("NF-")
    again = client.post(f"{A}/google", json={"credential": "y" * 30}).json()   # same Google subject -> same account
    assert client.get(f"{A}/me", headers={"Authorization": "Bearer " + again["access_token"]}).json()["id"] == me["id"]
    # a Google-only account has no password, so password login must fail generically
    assert client.post(f"{A}/login", json={"email": "gia@testmail.dev", "password": PW}).status_code == 401
    # a verified Google email attaches to an existing password account instead of creating a duplicate
    existing = make_user(client, "gl")
    monkeypatch.setattr(auth_router, "_verify_google", lambda cred: {"sub": "g-999", "email": existing["email"], "email_verified": True, "name": "X"})
    t = client.post(f"{A}/google", json={"credential": "z" * 30}).json()
    assert client.get(f"{A}/me", headers={"Authorization": "Bearer " + t["access_token"]}).json()["id"] == existing["id"]


def test_google_disabled_without_client_id(client):
    assert client.post(f"{A}/google", json={"credential": "x" * 30}).status_code == 501
    assert client.get(f"{A}/providers").json()["google_client_id"] is None


def test_password_reset_flow(client, monkeypatch):
    sent = []
    async def fake_send(to, subject, html, text): sent.append((to, text)); return True
    monkeypatch.setattr(mailer, "enabled", lambda: True); monkeypatch.setattr(mailer, "send", fake_send)
    u = make_user(client, "rs")
    assert client.post(f"{A}/forgot", json={"email": "nobody@testmail.dev"}).status_code == 202 and sent == []   # same answer, nothing sent
    assert client.post(f"{A}/forgot", json={"email": u["email"]}).status_code == 202 and len(sent) == 1
    token = sent[0][1].split("token=")[1].split()[0]
    assert client.post(f"{A}/reset", json={"token": token, "new_password": "short"}).status_code in (422,)
    assert client.post(f"{A}/reset", json={"token": token, "new_password": "Brand-New-Passw0rd"}).status_code == 204
    assert client.post(f"{A}/reset", json={"token": token, "new_password": "Another-Passw0rd9"}).status_code == 400   # single use
    assert client.post(f"{A}/login", json={"email": u["email"], "password": PW}).status_code == 401
    assert client.post(f"{A}/login", json={"email": u["email"], "password": "Brand-New-Passw0rd"}).status_code == 200
    assert client.post(f"{A}/refresh", json={"refresh_token": u["tokens"]["refresh_token"]}).status_code == 401   # old sessions revoked


def test_forgot_unavailable_without_email_provider(client):
    assert client.post(f"{A}/forgot", json={"email": "x@testmail.dev"}).status_code == 501
