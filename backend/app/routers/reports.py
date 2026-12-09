import csv
import io
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from ..db import fetch, jsonable, rpc
from ..deps import Principal, admin_only
from ..errors import ApiError

router = APIRouter(prefix="/admin/reports", tags=["Admin reports"], dependencies=[Depends(admin_only)])


def _range(frm: date | None, to: date | None, default_days: int = 30) -> tuple[date, date]:
    to = to or date.today(); frm = frm or to - timedelta(days=default_days)
    if frm > to:
        raise ApiError(422, "validation_error", "'from' must not be after 'to'")
    return frm, to


@router.get("/revenue", summary="Bookings, completed value, verified revenue and commission over time")
async def revenue(bucket: Literal["day", "week", "month"] = "day", date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> dict:
    frm, to = _range(date_from, date_to)
    rows = await rpc(u.id, "report_revenue", p_from=frm, p_to=to, p_bucket=bucket)
    tot = {k: sum(float(r[k]) for r in rows) for k in ("bookings_created", "bookings_completed", "gross_amount", "verified_revenue", "commission")}
    return jsonable({"from": frm, "to": to, "bucket": bucket, "series": rows, "totals": tot})


@router.get("/funnel", summary="Status mix, completion/cancellation rates, time to assign, top cancel reasons")
async def funnel(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> dict:
    frm, to = _range(date_from, date_to)
    return {"from": frm.isoformat(), "to": to.isoformat(), **await rpc(u.id, "report_funnel", p_from=frm, p_to=to)}


@router.get("/technicians", summary="Technician performance: jobs, acceptance rate, rating, commission")
async def technician_perf(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> list[dict]:
    frm, to = _range(date_from, date_to)
    return jsonable(await rpc(u.id, "report_technician_performance", p_from=frm, p_to=to))


@router.get("/services", summary="Demand by service")
async def service_demand(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> list[dict]:
    frm, to = _range(date_from, date_to)
    return jsonable(await rpc(u.id, "report_service_demand", p_from=frm, p_to=to))


def _safe(v: object) -> object:
    """Neutralise spreadsheet formula injection."""
    s = "" if v is None else str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


def _csv(name: str, headers: list[str], rows: list[dict]) -> StreamingResponse:
    buf = io.StringIO(); w = csv.writer(buf); w.writerow(headers)
    for r in rows:
        w.writerow([_safe(r.get(h)) for h in headers])
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}-{date.today()}.csv"'})


@router.get("/export/bookings.csv", summary="Bookings export")
async def export_bookings(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> StreamingResponse:
    frm, to = _range(date_from, date_to, 90)
    rows = await fetch(u.id, "select b.reference, b.status, b.booking_type, s.name as service, b.address_snapshot->>'locality' as locality, b.scheduled_start, b.quoted_price, b.final_amount, b.created_at, b.completed_at from public.bookings b join public.services s on s.id = b.service_id where b.created_at::date between %s and %s order by b.created_at", (frm, to))
    return _csv("bookings", ["reference", "status", "booking_type", "service", "locality", "scheduled_start", "quoted_price", "final_amount", "created_at", "completed_at"], rows)


@router.get("/export/payments.csv", summary="Payments export")
async def export_payments(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"), u: Principal = Depends(admin_only)) -> StreamingResponse:
    frm, to = _range(date_from, date_to, 90)
    rows = await fetch(u.id, "select b.reference, p.amount, p.method, p.status, p.txn_reference, p.paid_at, p.verified_at from public.payments p join public.bookings b on b.id = p.booking_id where p.paid_at::date between %s and %s order by p.paid_at", (frm, to))
    return _csv("payments", ["reference", "amount", "method", "status", "txn_reference", "paid_at", "verified_at"], rows)
