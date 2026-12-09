import os
import uuid

os.environ.setdefault("DATABASE_URL", "postgresql://postgres:postgres@localhost:54322/nammafix")
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["RATE_LIMIT_PER_MIN"] = "100000"
os.environ["AUTH_RATE_LIMIT_PER_MIN"] = "100000"
os.environ["ENV"] = "development"

import psycopg  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

PW = "Str0ng-Passw0rd!"


@pytest.fixture(scope="session", autouse=True)
def clean_database():
    """Tests start from a known state. Refuses to run against anything but a local database."""
    url = os.environ["DATABASE_URL"]
    assert "localhost" in url or "127.0.0.1" in url, "Refusing to reset a non-local database"
    sql("truncate table auth.users, public.bookings, public.notifications, public.audit_logs, public.commission_rules, public.idempotency_keys, public.settlements, public.analytics_events, public.app_files restart identity cascade")
    sql("update public.services set active = false, price = null, inspection_fee = null, includes = '{}', excludes = '{}', prep_notes = '{}', warranty_note = null")
    sql("update public.service_categories set active = false")
    sql("update public.service_areas set enabled = false")
    sql("delete from public.service_area_categories")
    yield


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def sql(q: str, *args):
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as c:
        cur = c.execute(q, args)
        return cur.fetchall() if cur.description else None


def make_user(client: TestClient, prefix: str, admin: bool = False, name: str | None = None):
    email = f"{prefix}-{uuid.uuid4().hex[:8]}@testmail.dev"
    r = client.post("/api/v1/auth/register", json={"email": email, "password": PW, "full_name": name or prefix.title() + " Tester"})
    assert r.status_code == 201, r.text
    t = r.json()
    uid = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {t['access_token']}"}).json()["id"]
    if admin:
        sql("insert into public.user_roles (user_id, role) values (%s,'ADMIN') on conflict do nothing", uid)
    return {"email": email, "id": uid, "h": {"Authorization": f"Bearer {t['access_token']}"}, "tokens": t}
