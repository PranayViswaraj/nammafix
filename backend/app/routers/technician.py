from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from ..db import acting, execute, fetch, fetch_one, jsonable, rpc
from ..deps import Principal, current_user
from ..errors import ApiError
from ..schemas import (ArrivalIn, AvailabilityIn, DocumentIn, EstimateIn, OfferResponseIn, PaymentIn, ReferenceIn, TechApplyIn, TechSettingsIn)

router = APIRouter(prefix="/technician", tags=["Technician"])


@router.post("/apply", status_code=201, summary="Apply to become a technician (admin verifies before any job)")
async def apply(b: TechApplyIn, u: Principal = Depends(current_user)) -> dict:
    await rpc(u.id, "apply_as_technician", p_name=b.full_name, p_phone=b.phone, p_bio=b.bio, p_experience=b.experience_years)
    return {"status": "APPLICATION_SUBMITTED"}


@router.get("/me", summary="My technician profile, verification progress and ratings")
async def me(u: Principal = Depends(current_user)) -> dict:
    t = await fetch_one(u.id, "select t.*, r.avg_rating, coalesce(r.review_count, 0) as review_count from public.technicians t left join public.technician_ratings r on r.technician_id = t.user_id where t.user_id = %s", (u.id,))
    if not t:
        raise ApiError(404, "not_found", "You have not applied as a technician yet.")
    t["skills"] = [r["category_id"] for r in await fetch(u.id, "select category_id from public.technician_skills where technician_id = %s", (u.id,))]
    t["areas"] = [r["area_id"] for r in await fetch(u.id, "select area_id from public.technician_service_areas where technician_id = %s", (u.id,))]
    t["availability"] = await fetch(u.id, "select weekday, start_time::text, end_time::text from public.technician_availability where technician_id = %s order by weekday, start_time", (u.id,))
    t["documents"] = await fetch(u.id, "select id, doc_type, status, review_notes, created_at from public.technician_documents where technician_id = %s", (u.id,))
    t["references"] = await fetch(u.id, "select id, name, relationship, status from public.technician_references where technician_id = %s", (u.id,))
    t["assessments"] = await fetch(u.id, "select category_id, status from public.technician_skill_assessments where technician_id = %s", (u.id,))
    t["verification"] = {
        "phone_verified": t["phone_verified"],
        "identity_approved": any(d["doc_type"] == "IDENTITY" and d["status"] == "APPROVED" for d in t["documents"]),
        "reference_verified": any(r["status"] == "VERIFIED" for r in t["references"]),
        "skill_passed": any(a["status"] == "PASSED" for a in t["assessments"]),
    }
    return jsonable(t)


@router.patch("/me", summary="Pause or resume jobs, set daily cap, skills and service areas")
async def update_me(b: TechSettingsIn, u: Principal = Depends(current_user)) -> dict:
    async with acting(u.id) as c:
        if b.accepting_jobs is not None:
            await c.execute("update public.technicians set accepting_jobs = %s where user_id = %s", (b.accepting_jobs, u.id))
        if b.max_daily_jobs is not None:
            await c.execute("update public.technicians set max_daily_jobs = %s where user_id = %s", (b.max_daily_jobs, u.id))
        if b.skills is not None:
            await c.execute("delete from public.technician_skills where technician_id = %s", (u.id,))
            for k in b.skills:
                await c.execute("insert into public.technician_skills (technician_id, category_id) values (%s,%s)", (u.id, k))
        if b.areas is not None:
            await c.execute("delete from public.technician_service_areas where technician_id = %s", (u.id,))
            for a in b.areas:
                await c.execute("insert into public.technician_service_areas (technician_id, area_id) values (%s,%s)", (u.id, a))
    return await me(u)


@router.put("/availability", summary="Replace my weekly working hours (IST)")
async def set_availability(b: list[AvailabilityIn], u: Principal = Depends(current_user)) -> dict:
    async with acting(u.id) as c:
        await c.execute("delete from public.technician_availability where technician_id = %s", (u.id,))
        for x in b:
            await c.execute("insert into public.technician_availability (technician_id, weekday, start_time, end_time) values (%s,%s,%s,%s)", (u.id, x.weekday, x.start_time, x.end_time))
    return {"saved": len(b)}


@router.post("/references", status_code=201, summary="Add a personal/professional reference")
async def add_reference(b: ReferenceIn, u: Principal = Depends(current_user)) -> dict:
    return jsonable(await fetch_one(u.id, "insert into public.technician_references (technician_id, name, phone, relationship) values (%s,%s,%s,%s) returning id, status", (u.id, b.name, b.phone, b.relationship)))


@router.post("/documents", status_code=201, summary="Register an uploaded document for review")
async def add_document(b: DocumentIn, u: Principal = Depends(current_user)) -> dict:
    if not b.storage_path.startswith(f"{u.id}/"):
        raise ApiError(422, "invalid_path", "storage_path must start with your user id.")
    return jsonable(await fetch_one(u.id, "insert into public.technician_documents (technician_id, doc_type, storage_path) values (%s,%s,%s) returning id, status", (u.id, b.doc_type, b.storage_path)))


# ---------- offers & jobs ----------
@router.get("/offers", summary="Open job offers waiting for my response")
async def offers(u: Principal = Depends(current_user)) -> list[dict]:
    return jsonable(await rpc(u.id, "my_offers"))


@router.post("/offers/{offer_id}/respond", summary="Accept or decline an offer")
async def respond(offer_id: UUID, b: OfferResponseIn, u: Principal = Depends(current_user)) -> dict:
    return jsonable(await rpc(u.id, "respond_offer", p_offer=offer_id, p_accept=b.accept))


@router.get("/jobs", summary="My assigned jobs")
async def jobs(status: str | None = None, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0), u: Principal = Depends(current_user)) -> list[dict]:
    p: dict = {"u": u.id, "limit": limit, "offset": offset}; w = ""
    if status:
        w = " and b.status::text = %(st)s"; p["st"] = status.upper()
    return jsonable(await fetch(u.id, f"select b.id, b.reference, b.status, b.booking_type, b.scheduled_start, b.quoted_price, b.final_amount, b.address_snapshot, s.name as service_name from public.bookings b join public.services s on s.id = b.service_id where b.technician_id = %(u)s{w} order by b.scheduled_start desc limit %(limit)s offset %(offset)s", p))


@router.post("/jobs/{booking_id}/arrive", summary="Confirm arrival with the customer's 4-digit code")
async def arrive(booking_id: UUID, b: ArrivalIn, u: Principal = Depends(current_user)) -> dict:
    r = await rpc(u.id, "verify_arrival", p_booking=booking_id, p_code=b.code)
    if r == "LOCKED":
        raise ApiError(423, "locked", "Too many wrong codes. Ask NammaFix support to issue a new code.")
    if r == "WRONG":
        raise ApiError(403, "wrong_code", "That code is not correct. Ask the customer to check their booking.")
    return {"status": "ARRIVED"}


@router.post("/jobs/{booking_id}/start", status_code=204, summary="Start work (needs an approved estimate for inspection jobs)")
async def start(booking_id: UUID, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "job_action", p_booking=booking_id, p_action="start")


@router.post("/jobs/{booking_id}/complete", status_code=204, summary="Mark the job completed")
async def complete(booking_id: UUID, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "job_action", p_booking=booking_id, p_action="complete")


@router.post("/jobs/{booking_id}/close-inspection", status_code=204, summary="Close an inspection job with the visit charge only")
async def close_inspection(booking_id: UUID, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "job_action", p_booking=booking_id, p_action="close_inspection")


@router.post("/jobs/{booking_id}/estimate", status_code=201, summary="Send an itemised written estimate")
async def estimate(booking_id: UUID, b: EstimateIn, u: Principal = Depends(current_user)) -> dict:
    items = [{"kind": i.kind, "description": i.description, "amount": float(i.amount)} for i in b.items]
    eid = await rpc(u.id, "submit_estimate", p_booking=booking_id, p_items=items, p_tax=b.tax, p_valid_hours=b.valid_hours, p_notes=b.notes)
    return {"estimate_id": str(eid)}


@router.post("/jobs/{booking_id}/payment", status_code=201, summary="Record the cash/UPI payment you collected")
async def payment(booking_id: UUID, b: PaymentIn, u: Principal = Depends(current_user)) -> dict:
    pid = await rpc(u.id, "record_payment", p_booking=booking_id, p_method=b.method, p_amount=b.amount, p_txn=b.txn_reference)
    return {"payment_id": str(pid), "status": "PENDING_VERIFICATION"}


# ---------- money ----------
@router.get("/earnings", summary="Earnings summary for a date range")
async def earnings(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(current_user)) -> dict:
    to = date_to or date.today(); frm = date_from or to - timedelta(days=30)
    return jsonable(await rpc(u.id, "technician_earnings", p_from=frm, p_to=to) | {"from": frm, "to": to})


@router.get("/commissions", summary="Commission lines per completed job")
async def commissions(limit: int = Query(50, ge=1, le=200), u: Principal = Depends(current_user)) -> list[dict]:
    return jsonable(await fetch(u.id, "select c.*, b.reference from public.technician_commissions c join public.bookings b on b.id = c.booking_id where c.technician_id = %s order by c.created_at desc limit %s", (u.id, limit)))


@router.get("/settlements", summary="Settlement statements")
async def settlements(u: Principal = Depends(current_user)) -> list[dict]:
    return jsonable(await fetch(u.id, "select * from public.settlements where technician_id = %s order by created_at desc", (u.id,)))
