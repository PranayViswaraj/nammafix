"""End-to-end through the HTTP API against the real database rules: onboarding -> booking -> job -> payment -> commission -> reports."""
from datetime import date, datetime, timedelta, timezone

import pytest

from .conftest import make_user, sql

API = "/api/v1"
IST = timezone(timedelta(hours=5, minutes=30))


def slot(days=1, hour=10):
    d = datetime.now(IST).replace(hour=hour, minute=0, second=0, microsecond=0) + timedelta(days=days)
    return d.isoformat()


@pytest.fixture(scope="module")
def world(client):
    admin = make_user(client, "admin", admin=True)
    cust, cust2, tech = make_user(client, "cust"), make_user(client, "cust"), make_user(client, "tech", name="Ravi Kumar")
    H = admin["h"]
    cats = client.get(f"{API}/admin/categories", headers=H).json()
    plumbing = next(c for c in cats if c["slug"] == "plumbing")
    assert client.patch(f"{API}/admin/categories/{plumbing['id']}?active=true", headers=H).status_code == 204
    areas = client.get(f"{API}/admin/areas", headers=H).json()
    area = areas[0]
    assert client.patch(f"{API}/admin/areas/{area['id']}", headers=H, json={"enabled": True, "categories": [plumbing["id"]]}).status_code == 204
    svcs = client.get(f"{API}/admin/services", headers=H).json()
    fixed = next(s for s in svcs if s["category_id"] == plumbing["id"] and s["slug"] == "tap-repair")
    insp = next(s for s in svcs if s["category_id"] == plumbing["id"] and s["slug"] != "tap-repair")
    r = client.patch(f"{API}/admin/services/{fixed['id']}", headers=H, json={"booking_type": "FIXED_PRICE", "price": 500, "includes": ["Tap washer replacement"], "prep_notes": ["Close the main valve"], "warranty_note": "7-day workmanship warranty", "active": True})
    assert r.status_code == 204, r.text
    r = client.patch(f"{API}/admin/services/{insp['id']}", headers=H, json={"booking_type": "INSPECTION", "inspection_fee": 200, "active": True})
    assert r.status_code == 204, r.text
    assert client.put(f"{API}/admin/commission", headers=H, json={"rate_percent": 15}).status_code == 200
    addr = client.post(f"{API}/addresses", headers=cust["h"], json={"label": "Home", "line1": "12 Test Street", "area_id": area["id"], "pincode": "600020", "is_default": True}).json()["id"]
    addr2 = client.post(f"{API}/addresses", headers=cust2["h"], json={"label": "Home", "line1": "99 Other Street", "area_id": area["id"], "pincode": "600020"}).json()["id"]
    return dict(admin=admin, cust=cust, cust2=cust2, tech=tech, plumbing=plumbing, area=area, fixed=fixed, insp=insp, addr=addr, addr2=addr2)


def onboard_and_activate(client, w):
    t, H = w["tech"], w["admin"]["h"]
    assert client.post(f"{API}/technician/apply", headers=t["h"], json={"full_name": "Ravi Kumar", "phone": "9876543210", "experience_years": 6}).status_code == 201
    assert client.patch(f"{API}/technician/me", headers=t["h"], json={"skills": [w["plumbing"]["id"]], "areas": [w["area"]["id"]], "max_daily_jobs": 6}).status_code == 200
    assert client.put(f"{API}/technician/availability", headers=t["h"], json=[{"weekday": d, "start_time": "06:00", "end_time": "20:00"} for d in range(7)]).status_code == 200
    ref = client.post(f"{API}/technician/references", headers=t["h"], json={"name": "Previous Employer", "phone": "9000000001", "relationship": "Employer"}).json()["id"]
    doc = client.post(f"{API}/technician/documents", headers=t["h"], json={"doc_type": "IDENTITY", "storage_path": f"{t['id']}/id.jpg"}).json()["id"]
    # activation is refused until every check passes (enforced by the database)
    r = client.patch(f"{API}/admin/technicians/{t['id']}/status", headers=H, json={"status": "ACTIVE"})
    assert r.status_code == 400, r.text
    assert client.patch(f"{API}/admin/technicians/{t['id']}/documents/{doc}", headers=H, json={"status": "APPROVED"}).status_code == 204
    assert client.patch(f"{API}/admin/technicians/{t['id']}/references/{ref}", headers=H, json={"status": "VERIFIED"}).status_code == 204
    ass = client.get(f"{API}/admin/technicians/{t['id']}", headers=H).json()["assessments"]
    assert ass, "assessment row should be created when a skill is added"
    assert client.patch(f"{API}/admin/technicians/{t['id']}/assessments/{ass[0]['id']}", headers=H, json={"status": "PASSED"}).status_code == 204
    r = client.patch(f"{API}/admin/technicians/{t['id']}/status", headers=H, json={"status": "ACTIVE", "phone_verified": True})
    assert r.status_code == 204, r.text


def test_catalogue_shows_only_live_items(client, world):
    cat = client.get(f"{API}/catalogue").json()
    assert [c["slug"] for c in cat["categories"]] == ["plumbing"]
    assert {s["slug"] for s in cat["services"]} >= {"tap-repair"}
    svc = client.get(f"{API}/services/tap-repair").json()
    assert svc["price"] == 500.0 and svc["includes"] == ["Tap washer replacement"] and svc["rating"]["count"] == 0
    assert client.get(f"{API}/services/not-live-service").status_code == 404
    assert any(x["slug"] == "tap-repair" for x in client.get(f"{API}/search", params={"q": "tap"}).json())
    stats = client.get(f"{API}/stats").json()
    assert stats["services_live"] >= 2 and stats["localities_open"] >= 1


def test_booking_idempotency_duplicates_and_isolation(client, world):
    c, H = world["cust"], world["cust"]["h"]
    body = {"service_id": world["fixed"]["id"], "address_id": world["addr"], "scheduled_start": slot(1, 10), "description": "Dripping kitchen tap"}
    r1 = client.post(f"{API}/bookings", headers={**H, "Idempotency-Key": "key-12345678"}, json=body)
    assert r1.status_code == 201, r1.text
    r2 = client.post(f"{API}/bookings", headers={**H, "Idempotency-Key": "key-12345678"}, json=body)
    assert r2.json()["id"] == r1.json()["id"], "same key must replay the same booking"
    r3 = client.post(f"{API}/bookings", headers={**H, "Idempotency-Key": "key-12345678"}, json={**body, "description": "different"})
    assert r3.status_code == 422 and r3.json()["error"]["code"] == "idempotency_mismatch"
    dup = client.post(f"{API}/bookings", headers=H, json=body)
    assert dup.status_code == 409
    world["booking_id"] = r1.json()["id"]
    # another customer cannot see it
    assert client.get(f"{API}/bookings/{world['booking_id']}", headers=world["cust2"]["h"]).status_code == 404
    assert client.get(f"{API}/bookings", headers=world["cust2"]["h"]).json()["total"] == 0
    # slot rules
    assert client.post(f"{API}/bookings", headers=H, json={**body, "scheduled_start": slot(1, 23)}).status_code == 400
    assert client.post(f"{API}/bookings", headers=H, json={**body, "scheduled_start": "2030-01-01T10:00:00"}).status_code == 422


def test_reschedule_limits(client, world):
    H, bid = world["cust"]["h"], world["booking_id"]
    assert client.post(f"{API}/bookings/{bid}/reschedule", headers=H, json={"scheduled_start": slot(2, 11)}).status_code == 204
    assert client.post(f"{API}/bookings/{bid}/reschedule", headers=H, json={"scheduled_start": slot(2, 12)}).status_code == 204
    r = client.post(f"{API}/bookings/{bid}/reschedule", headers=H, json={"scheduled_start": slot(2, 13)})
    assert r.status_code == 400 and "at most twice" in r.json()["error"]["message"]
    ics = client.get(f"{API}/bookings/{bid}/calendar.ics", headers=H)
    assert ics.status_code == 200 and "BEGIN:VEVENT" in ics.text and "Tap" in ics.text and ics.headers["content-type"].startswith("text/calendar")


def test_technician_onboarding_gate(client, world):
    onboard_and_activate(client, world)
    me = client.get(f"{API}/technician/me", headers=world["tech"]["h"]).json()
    assert me["status"] == "ACTIVE" and all(me["verification"].values())


def test_assign_arrival_code_and_job_lifecycle(client, world):
    H, A, T, bid = world["cust"]["h"], world["admin"]["h"], world["tech"], world["booking_id"]
    assert client.post(f"{API}/admin/bookings/{bid}/assign", headers=A, json={"technician_id": T["id"]}).status_code == 204
    detail = client.get(f"{API}/bookings/{bid}", headers=H).json()
    assert detail["status"] == "ASSIGNED" and detail["technician"]["name"] == "Ravi Kumar"
    code = client.get(f"{API}/bookings/{bid}/arrival-code", headers=H).json()["code"]
    assert len(code) == 4
    assert client.get(f"{API}/bookings/{bid}/arrival-code", headers=T["h"]).status_code == 404, "technician must not see the code"
    wrong = "0000" if code != "0000" else "1111"
    r = client.post(f"{API}/technician/jobs/{bid}/arrive", headers=T["h"], json={"code": wrong})
    assert r.status_code == 403 and r.json()["error"]["code"] == "wrong_code"
    assert client.post(f"{API}/technician/jobs/{bid}/start", headers=T["h"]).status_code == 400, "cannot start before arriving"
    assert client.post(f"{API}/technician/jobs/{bid}/arrive", headers=T["h"], json={"code": code}).json()["status"] == "ARRIVED"
    assert client.post(f"{API}/technician/jobs/{bid}/start", headers=T["h"]).status_code == 204
    assert client.post(f"{API}/technician/jobs/{bid}/complete", headers=T["h"]).status_code == 204
    done = client.get(f"{API}/bookings/{bid}", headers=H).json()
    assert done["status"] == "COMPLETED" and done["final_amount"] == 500.0
    assert [h["status"] for h in done["history"]][-1] == "COMPLETED"


def test_payment_commission_and_settlement(client, world):
    A, T, bid = world["admin"]["h"], world["tech"], world["booking_id"]
    p = client.post(f"{API}/technician/jobs/{bid}/payment", headers=T["h"], json={"method": "CASH", "amount": 500})
    assert p.status_code == 201, p.text
    pid = p.json()["payment_id"]
    assert client.get(f"{API}/technician/commissions", headers=T["h"]).json() == [], "no commission before verification"
    pend = client.get(f"{API}/admin/payments", headers=A, params={"status": "PENDING_VERIFICATION"}).json()
    assert any(x["id"] == pid for x in pend)
    assert client.post(f"{API}/admin/payments/{pid}/verify", headers=A, json={"approve": True}).status_code == 204
    com = client.get(f"{API}/technician/commissions", headers=T["h"]).json()
    assert len(com) == 1 and com[0]["commission_amount"] == 75.0 and com[0]["technician_share"] == 425.0 and com[0]["collected_by"] == "TECHNICIAN"
    e = client.get(f"{API}/technician/earnings", headers=T["h"]).json()
    assert e["jobs_completed"] >= 1 and e["commission"] == 75.0
    s = client.post(f"{API}/admin/technicians/{T['id']}/settlements", headers=A).json()["settlement_id"]
    st = next(x for x in client.get(f"{API}/admin/settlements", headers=A).json() if x["id"] == s)
    assert st["net_amount"] == -75.0, "cash job: technician owes the platform the commission"
    assert client.post(f"{API}/admin/settlements/{s}/settle", headers=A, json={"reference": "CASHDEP-001"}).status_code == 204


def test_review_updates_public_rating(client, world):
    H, bid = world["cust"]["h"], world["booking_id"]
    assert client.post(f"{API}/bookings/{bid}/review", headers=H, json={"rating": 5, "comment": "Quick and tidy work"}).status_code == 201
    assert client.post(f"{API}/bookings/{bid}/review", headers=H, json={"rating": 4}).status_code in (400, 409)
    svc = client.get(f"{API}/services/tap-repair").json()
    assert svc["rating"]["count"] == 1 and svc["rating"]["average"] == 5.0
    assert svc["reviews"][0]["comment"] == "Quick and tidy work" and " " not in (svc["reviews"][0]["reviewer"] or "")


def test_reports_match_ledger(client, world):
    A = world["admin"]["h"]
    rev = client.get(f"{API}/admin/reports/revenue", headers=A, params={"bucket": "day"}).json()
    assert rev["totals"]["verified_revenue"] >= 500.0 and rev["totals"]["commission"] >= 75.0
    assert len(rev["series"]) == 31
    fun = client.get(f"{API}/admin/reports/funnel", headers=A).json()
    assert fun["total"] >= 1 and fun["by_status"].get("COMPLETED", 0) >= 1
    perf = client.get(f"{API}/admin/reports/technicians", headers=A).json()
    me = next(p for p in perf if p["technician_id"] == world["tech"]["id"])
    assert me["jobs_completed"] >= 1 and me["avg_rating"] == 5.0
    dem = client.get(f"{API}/admin/reports/services", headers=A).json()
    assert any(d["service_name"] and d["bookings"] >= 1 for d in dem)
    csv = client.get(f"{API}/admin/reports/export/bookings.csv", headers=A)
    assert csv.headers["content-type"].startswith("text/csv") and "reference,status" in csv.text
    assert client.get(f"{API}/admin/reports/revenue", headers=A, params={"bucket": "year"}).status_code == 422
    assert client.get(f"{API}/admin/reports/revenue", headers=world["cust"]["h"]).status_code == 403


def test_notifications_tickets_and_audit(client, world):
    C = world["cust"]["h"]
    n = client.get(f"{API}/notifications", headers=C).json()
    assert n["unread"] >= 2 and any("Technician assigned" in i["title"] for i in n["items"])
    assert client.post(f"{API}/notifications/read-all", headers=C).json()["updated"] >= 2
    assert client.get(f"{API}/notifications", headers=C, params={"unread": True}).json()["unread"] == 0
    t = client.post(f"{API}/tickets", headers=C, json={"kind": "COMPLAINT", "category": "SERVICE_QUALITY", "subject": "Please check my invoice", "body": "The total looks higher than expected", "booking_id": world["booking_id"]})
    assert t.status_code == 201, t.text
    tid = t.json()["ticket_id"]
    assert client.get(f"{API}/tickets/{tid}", headers=world["cust2"]["h"]).status_code == 404
    A = world["admin"]["h"]
    assert client.post(f"{API}/tickets/{tid}/messages", headers=A, json={"body": "We are looking into it"}).status_code == 201
    assert client.patch(f"{API}/admin/tickets/{tid}", headers=A, json={"status": "RESOLVED", "resolution": "Invoice explained"}).status_code == 204
    detail = client.get(f"{API}/tickets/{tid}", headers=C).json()
    assert detail["status"] == "RESOLVED" and detail["messages"][0]["is_staff"] is True
    logs = client.get(f"{API}/admin/audit-logs", headers=A, params={"limit": 20}).json()
    assert logs and all("action" in l for l in logs)


def test_admin_settings_readiness_and_role_management(client, world):
    A = world["admin"]["h"]
    ready = client.get(f"{API}/admin/readiness", headers=A).json()
    keys = {c["key"]: c["ok"] for c in ready["checks"]}
    assert keys["commission"] and keys["localities"] and keys["services"] and keys["technicians"]
    assert client.patch(f"{API}/admin/settings/support_phone", headers=A, json={"value": "+91 90000 00000"}).status_code == 204
    assert client.get(f"{API}/settings/public").json()["support_phone"] == "+91 90000 00000"
    assert client.patch(f"{API}/admin/settings/not_a_setting", headers=A, json={"value": 1}).status_code == 404
    u = make_user(client, "promote")
    assert client.put(f"{API}/admin/users/{u['id']}/roles", headers=A, json={"role": "ADMIN"}).status_code == 204
    assert client.get(f"{API}/admin/dashboard", headers=u["h"]).status_code == 200
    assert client.delete(f"{API}/admin/users/{world['admin']['id']}/roles/ADMIN", headers=A).status_code == 409
    sql("update public.system_settings set value = 'null'::jsonb where key = 'support_phone'")


def test_customer_cannot_use_technician_or_admin_endpoints(client, world):
    C = world["cust2"]["h"]
    assert client.get(f"{API}/technician/offers", headers=C).status_code in (200, 403)
    assert client.get(f"{API}/technician/earnings", headers=C).status_code == 403
    assert client.post(f"{API}/admin/payments/00000000-0000-0000-0000-000000000000/verify", headers=C, json={"approve": True}).status_code == 403
    assert client.post(f"{API}/technician/jobs/{world['booking_id']}/start", headers=C).status_code == 404
