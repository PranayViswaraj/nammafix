import uuid

from app.middleware import RateLimiter
from app.security import password_problem

from .conftest import PW, make_user


def test_health_and_ready(client):
    assert client.get("/health").json() == {"status": "ok"}
    r = client.get("/ready")
    assert r.status_code == 200 and r.json()["database"] is True


def test_register_login_me(client):
    u = make_user(client, "cust")
    me = client.get("/api/v1/auth/me", headers=u["h"]).json()
    assert me["email"] == u["email"] and "CUSTOMER" in me["roles"] and me["profile"]["full_name"]
    r = client.post("/api/v1/auth/login", json={"email": u["email"], "password": PW})
    assert r.status_code == 200 and r.json()["token_type"] == "bearer"


def test_weak_password_and_duplicate_email(client):
    r = client.post("/api/v1/auth/register", json={"email": "weak@testmail.dev", "password": "qwerty12345", "full_name": "Weak Pw"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "weak_password"
    u = make_user(client, "dup")
    r = client.post("/api/v1/auth/register", json={"email": u["email"], "password": PW, "full_name": "Dup Again"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "email_taken"


def test_wrong_password_then_lockout(client):
    u = make_user(client, "lock")
    for _ in range(5):
        r = client.post("/api/v1/auth/login", json={"email": u["email"], "password": "wrong-password-1"})
        assert r.status_code == 401
    r = client.post("/api/v1/auth/login", json={"email": u["email"], "password": PW})
    assert r.status_code == 429 and r.json()["error"]["code"] == "account_locked"


def test_unknown_email_gives_same_error(client):
    r = client.post("/api/v1/auth/login", json={"email": f"{uuid.uuid4().hex}@testmail.dev", "password": PW})
    assert r.status_code == 401 and r.json()["error"]["code"] == "invalid_credentials"


def test_refresh_rotation_and_reuse_detection(client):
    u = make_user(client, "rot")
    old = u["tokens"]["refresh_token"]
    new = client.post("/api/v1/auth/refresh", json={"refresh_token": old})
    assert new.status_code == 200
    again = client.post("/api/v1/auth/refresh", json={"refresh_token": old})  # reuse of a rotated token
    assert again.status_code == 401 and again.json()["error"]["code"] == "token_reused"
    after = client.post("/api/v1/auth/refresh", json={"refresh_token": new.json()["refresh_token"]})  # family revoked
    assert after.status_code == 401


def test_logout_revokes_refresh_token(client):
    u = make_user(client, "out")
    rt = u["tokens"]["refresh_token"]
    assert client.post("/api/v1/auth/logout", json={"refresh_token": rt}).status_code == 204
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": rt}).status_code == 401


def test_change_password_revokes_sessions(client):
    u = make_user(client, "chg")
    r = client.post("/api/v1/auth/change-password", headers=u["h"], json={"current_password": PW, "new_password": "An0ther-Str0ng-One"})
    assert r.status_code == 204
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": u["tokens"]["refresh_token"]}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": u["email"], "password": "An0ther-Str0ng-One"}).status_code == 200


def test_protected_routes_need_token_and_role(client):
    assert client.get("/api/v1/bookings").status_code == 401
    assert client.get("/api/v1/bookings", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    u = make_user(client, "plain")
    r = client.get("/api/v1/admin/dashboard", headers=u["h"])
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


def test_validation_error_shape(client):
    r = client.post("/api/v1/auth/register", json={"email": "not-an-email", "password": "x", "full_name": ""})
    e = r.json()["error"]
    assert r.status_code == 422 and e["code"] == "validation_error" and e["request_id"] and any(d["field"] == "email" for d in e["details"])


def test_request_id_and_security_headers(client):
    r = client.get("/health", headers={"X-Request-ID": "abc123"})
    assert r.headers["x-request-id"] == "abc123" and r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"


def test_password_policy_unit():
    assert password_problem("short1") and password_problem("onlyletterslong") and password_problem("Str0ng-Passw0rd!") is None


def test_rate_limiter_unit():
    rl = RateLimiter()
    assert all(rl.allow("k", 3)[0] for _ in range(3))
    ok, retry = rl.allow("k", 3)
    assert not ok and retry > 0
    assert rl.allow("other", 3)[0]


def test_metrics_exposed(client):
    client.get("/health")
    body = client.get("/metrics").text
    assert "nammafix_http_requests_total" in body and "nammafix_http_request_seconds_bucket" in body
