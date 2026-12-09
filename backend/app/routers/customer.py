import hashlib
import json
from datetime import timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Response

from ..db import execute, fetch, fetch_one, jsonable, owner, rpc
from ..deps import Principal, current_user
from ..errors import ApiError
from ..schemas import AddressIn, BookingIn, CancelIn, DecisionIn, RescheduleIn, ReviewIn

router = APIRouter(tags=["Customer"])


# ---------- addresses ----------
@router.get("/addresses", summary="My saved addresses")
async def list_addresses(u: Principal = Depends(current_user)) -> list[dict]:
    return jsonable(await fetch(u.id, "select a.*, s.locality, s.enabled as area_open from public.customer_addresses a join public.service_areas s on s.id = a.area_id order by is_default desc, created_at"))


@router.post("/addresses", status_code=201, summary="Add an address")
async def add_address(b: AddressIn, u: Principal = Depends(current_user)) -> dict:
    row = await fetch_one(u.id, "insert into public.customer_addresses (user_id, label, line1, line2, landmark, area_id, pincode, is_default) values (%s,%s,%s,%s,%s,%s,%s,%s) returning id", (u.id, b.label, b.line1, b.line2, b.landmark, b.area_id, b.pincode, b.is_default))
    if b.is_default:
        await execute(u.id, "update public.customer_addresses set is_default = (id = %s) where user_id = %s", (row["id"], u.id))
    return jsonable(row)


@router.delete("/addresses/{address_id}", status_code=204, summary="Delete an address")
async def delete_address(address_id: UUID, u: Principal = Depends(current_user)) -> None:
    if not await execute(u.id, "delete from public.customer_addresses where id = %s", (address_id,)):
        raise ApiError(404, "not_found", "Address not found")


# ---------- bookings ----------
@router.post("/bookings", status_code=201, summary="Create a booking (supports Idempotency-Key)")
async def create_booking(b: BookingIn, u: Principal = Depends(current_user), idempotency_key: str | None = Header(default=None, min_length=8, max_length=80)) -> dict:
    payload = {"p_service": b.service_id, "p_address": b.address_id, "p_start": b.scheduled_start.astimezone(timezone.utc), "p_description": b.description, "p_photos": b.photo_paths}
    h = hashlib.sha256(json.dumps(jsonable(payload), sort_keys=True).encode()).hexdigest()
    if idempotency_key:
        async with owner() as c:
            row = await (await c.execute("select request_hash, response from public.idempotency_keys where user_id = %s and key = %s", (u.id, idempotency_key))).fetchone()
        if row:
            if row["request_hash"] != h:
                raise ApiError(422, "idempotency_mismatch", "This Idempotency-Key was already used with a different request.")
            return row["response"]
    res = await rpc(u.id, "create_booking", **payload)
    if idempotency_key:
        async with owner() as c:
            await c.execute("insert into public.idempotency_keys (key, user_id, request_hash, response, status_code) values (%s,%s,%s,%s,201) on conflict do nothing", (idempotency_key, u.id, h, json.dumps(res)))
    return res


@router.get("/bookings", summary="My bookings (paginated)")
async def list_bookings(status: str | None = None, limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0), u: Principal = Depends(current_user)) -> dict:
    where, params = "where (b.customer_id = %(u)s or b.technician_id = %(u)s)", {"u": u.id, "limit": limit, "offset": offset}
    if status:
        where += " and b.status::text = %(st)s"; params["st"] = status.upper()
    rows = await fetch(u.id, f"select b.id, b.reference, b.status, b.booking_type, b.scheduled_start, b.quoted_price, b.final_amount, b.address_snapshot->>'locality' as locality, s.name as service_name, s.slug as service_slug, count(*) over() as total from public.bookings b join public.services s on s.id = b.service_id {where} order by b.scheduled_start desc limit %(limit)s offset %(offset)s", params)
    total = rows[0]["total"] if rows else 0
    return jsonable({"items": [{k: v for k, v in r.items() if k != "total"} for r in rows], "total": total, "limit": limit, "offset": offset})


@router.get("/bookings/{booking_id}", summary="Booking detail with timeline, estimates, payment and people")
async def booking_detail(booking_id: UUID, u: Principal = Depends(current_user)) -> dict:
    b = await fetch_one(u.id, "select b.*, s.name as service_name, s.slug as service_slug from public.bookings b join public.services s on s.id = b.service_id where b.id = %s", (booking_id,))
    if not b:
        raise ApiError(404, "not_found", "Booking not found")
    b["history"] = await fetch(u.id, "select status, note, created_at from public.booking_status_history where booking_id = %s order by created_at, id", (booking_id,))
    ests = await fetch(u.id, "select * from public.booking_estimates where booking_id = %s order by version desc", (booking_id,))
    for e in ests:
        e["items"] = await fetch(u.id, "select kind, description, amount from public.estimate_items where estimate_id = %s order by id", (e["id"],))
    b["estimates"] = ests
    b["payment"] = await fetch_one(u.id, "select id, amount, method, status, txn_reference, paid_at from public.payments where booking_id = %s and status <> 'REJECTED'", (booking_id,))
    b["review"] = await fetch_one(u.id, "select rating, comment, created_at from public.reviews where booking_id = %s", (booking_id,))
    if b["customer_id"] == u.id and b["technician_id"]:
        rows = await rpc(u.id, "booking_technician", p_booking=booking_id)
        b["technician"] = rows[0] if rows else None
    if b["technician_id"] == u.id:
        rows = await rpc(u.id, "job_customer_contact", p_booking=booking_id)
        b["customer"] = rows[0] if rows else None
    return jsonable(b)


@router.post("/bookings/{booking_id}/cancel", status_code=204, summary="Cancel before work starts")
async def cancel(booking_id: UUID, b: CancelIn, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "cancel_booking", p_booking=booking_id, p_reason=b.reason)


@router.post("/bookings/{booking_id}/reschedule", status_code=204, summary="Move the slot (max twice, before arrival)")
async def reschedule(booking_id: UUID, b: RescheduleIn, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "reschedule_booking", p_booking=booking_id, p_start=b.scheduled_start)


@router.get("/bookings/{booking_id}/arrival-code", summary="Your 4-digit arrival code (customer only)")
async def arrival_code(booking_id: UUID, u: Principal = Depends(current_user)) -> dict:
    row = await fetch_one(u.id, "select code from public.booking_codes where booking_id = %s", (booking_id,))
    if not row:
        raise ApiError(404, "not_found", "No arrival code for this booking")
    return row


@router.post("/bookings/{booking_id}/estimates/{estimate_id}/decision", status_code=204, summary="Approve or reject an estimate")
async def decide(booking_id: UUID, estimate_id: UUID, b: DecisionIn, u: Principal = Depends(current_user)) -> None:
    await rpc(u.id, "decide_estimate", p_estimate=estimate_id, p_approve=b.approve)


@router.post("/bookings/{booking_id}/review", status_code=201, summary="Review a completed booking")
async def review(booking_id: UUID, b: ReviewIn, u: Principal = Depends(current_user)) -> dict:
    await rpc(u.id, "create_review", p_booking=booking_id, p_rating=b.rating, p_comment=b.comment)
    return {"ok": True}


def _esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace(";", "\;").replace(",", "\\,").replace("\n", "\\n")


@router.get("/bookings/{booking_id}/calendar.ics", summary="Add the booking to a calendar (iCalendar)")
async def calendar(booking_id: UUID, u: Principal = Depends(current_user)) -> Response:
    b = await fetch_one(u.id, "select b.reference, b.scheduled_start, b.duration_minutes, b.address_snapshot, s.name from public.bookings b join public.services s on s.id = b.service_id where b.id = %s and (b.customer_id = %s or b.technician_id = %s)", (booking_id, u.id, u.id))
    if not b:
        raise ApiError(404, "not_found", "Booking not found")
    from datetime import timedelta
    st = b["scheduled_start"].astimezone(timezone.utc); en = st + timedelta(minutes=b["duration_minutes"])
    a = b["address_snapshot"]; loc = ", ".join(x for x in (a.get("line1"), a.get("line2"), a.get("locality"), a.get("pincode")) if x)
    f = "%Y%m%dT%H%M%SZ"
    ics = "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NammaFix//Booking//EN", "BEGIN:VEVENT", f"UID:{booking_id}@nammafix", f"DTSTAMP:{st.strftime(f)}", f"DTSTART:{st.strftime(f)}", f"DTEND:{en.strftime(f)}",
                       f"SUMMARY:{_esc('NammaFix: ' + b['name'])}", f"DESCRIPTION:{_esc('Booking ' + b['reference'])}", f"LOCATION:{_esc(loc)}", "END:VEVENT", "END:VCALENDAR", ""])
    return Response(ics, media_type="text/calendar", headers={"Content-Disposition": f'attachment; filename="{b["reference"]}.ics"'})
