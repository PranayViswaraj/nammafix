from uuid import UUID

from fastapi import APIRouter, Depends, Query
from psycopg.types.json import Jsonb

from ..db import acting, execute, fetch, fetch_one, jsonable, owner, rpc
from ..deps import Principal, admin_only
from ..errors import ApiError
from ..schemas import (AreaPatch, AssignIn, CommissionIn, ReviewDecisionIn, RoleIn, ServiceIn, ServicePatch, SettingPatch, SettleIn, TechStatusIn, TicketUpdateIn, VerifyPaymentIn)

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(admin_only)])


@router.get("/dashboard", summary="Headline counts from live data")
async def dashboard(u: Principal = Depends(admin_only)) -> dict:
    return await rpc(u.id, "admin_dashboard")


@router.get("/readiness", summary="Launch checklist: what is still missing")
async def readiness(u: Principal = Depends(admin_only)) -> dict:
    return await rpc(u.id, "admin_readiness")


# ---------- bookings & matching ----------
@router.get("/bookings", summary="All bookings with filters")
async def bookings(status: str | None = None, q: str | None = Query(None, max_length=40), technician_id: UUID | None = None, limit: int = Query(30, ge=1, le=200), offset: int = Query(0, ge=0), u: Principal = Depends(admin_only)) -> dict:
    w, p = ["true"], {"limit": limit, "offset": offset}
    if status:
        w.append("b.status::text = %(st)s"); p["st"] = status.upper()
    if q:
        w.append("(b.reference ilike %(q)s or cp.full_name ilike %(q)s)"); p["q"] = f"%{q.replace('%', '')}%"
    if technician_id:
        w.append("b.technician_id = %(t)s"); p["t"] = technician_id
    rows = await fetch(u.id, f"select b.id, b.reference, b.status, b.booking_type, b.scheduled_start, b.quoted_price, b.final_amount, b.technician_id, b.address_snapshot->>'locality' as locality, s.name as service_name, cp.full_name as customer_name, tp.full_name as technician_name, count(*) over() as total from public.bookings b join public.services s on s.id = b.service_id left join public.profiles cp on cp.id = b.customer_id left join public.profiles tp on tp.id = b.technician_id where {' and '.join(w)} order by b.created_at desc limit %(limit)s offset %(offset)s", p)
    return jsonable({"items": [{k: v for k, v in r.items() if k != "total"} for r in rows], "total": rows[0]["total"] if rows else 0})


@router.post("/bookings/{booking_id}/assign", status_code=204, summary="Assign or reassign an ACTIVE technician")
async def assign(booking_id: UUID, b: AssignIn, u: Principal = Depends(admin_only)) -> None:
    await rpc(u.id, "admin_assign", p_booking=booking_id, p_tech=b.technician_id)


@router.post("/bookings/{booking_id}/run-matching", summary="Offer the booking to the best eligible technician")
async def run_matching(booking_id: UUID, u: Principal = Depends(admin_only)) -> dict:
    return {"offered_to": await rpc(u.id, "admin_run_matching", p_booking=booking_id)}


@router.post("/bookings/{booking_id}/reset-arrival-code", status_code=204, summary="Issue a new arrival code and unlock the visit")
async def reset_code(booking_id: UUID, u: Principal = Depends(admin_only)) -> None:
    await rpc(u.id, "admin_reset_arrival_code", p_booking=booking_id)


@router.post("/offers/expire", summary="Expire stale offers now (also runs every minute)")
async def expire(u: Principal = Depends(admin_only)) -> dict:
    return {"expired": await rpc(u.id, "expire_offers")}


# ---------- technicians ----------
@router.get("/technicians", summary="Technicians with verification progress")
async def technicians(status: str | None = None, u: Principal = Depends(admin_only)) -> list[dict]:
    w, p = "", {}
    if status:
        w = "where t.status::text = %(st)s"; p["st"] = status.upper()
    return jsonable(await fetch(u.id, f"select t.user_id, p.full_name, p.phone, t.status, t.phone_verified, t.accepting_jobs, t.created_at, r.avg_rating, coalesce(r.review_count,0) as review_count, (select count(*) from public.technician_documents d where d.technician_id = t.user_id and d.status = 'PENDING')::int as docs_pending from public.technicians t join public.profiles p on p.id = t.user_id left join public.technician_ratings r on r.technician_id = t.user_id {w} order by t.created_at desc", p))


@router.get("/technicians/{tid}", summary="Full verification file for one technician")
async def technician(tid: UUID, u: Principal = Depends(admin_only)) -> dict:
    t = await fetch_one(u.id, "select t.*, p.full_name, p.phone from public.technicians t join public.profiles p on p.id = t.user_id where t.user_id = %s", (tid,))
    if not t:
        raise ApiError(404, "not_found", "Technician not found")
    t["documents"] = await fetch(u.id, "select * from public.technician_documents where technician_id = %s order by created_at", (tid,))
    t["references"] = await fetch(u.id, "select * from public.technician_references where technician_id = %s order by created_at", (tid,))
    t["assessments"] = await fetch(u.id, "select * from public.technician_skill_assessments where technician_id = %s", (tid,))
    t["skills"] = await fetch(u.id, "select c.name from public.technician_skills s join public.service_categories c on c.id = s.category_id where s.technician_id = %s", (tid,))
    return jsonable(t)


@router.patch("/technicians/{tid}/status", status_code=204, summary="Change status (database refuses ACTIVE until all checks pass)")
async def tech_status(tid: UUID, b: TechStatusIn, u: Principal = Depends(admin_only)) -> None:
    cur = await fetch_one(u.id, "select phone_verified from public.technicians where user_id = %s", (tid,))
    if not cur:
        raise ApiError(404, "not_found", "Technician not found")
    await rpc(u.id, "admin_update_technician", p_tech=tid, p_status=b.status, p_phone_verified=cur["phone_verified"] if b.phone_verified is None else b.phone_verified, p_notes=b.notes)


_REVIEW_TABLES = {"documents": ("technician_documents", {"APPROVED", "REJECTED", "PENDING"}, "review_notes"), "references": ("technician_references", {"VERIFIED", "FAILED", "PENDING"}, "notes"),
                  "assessments": ("technician_skill_assessments", {"PASSED", "FAILED", "PENDING"}, None)}


@router.patch("/technicians/{tid}/{kind}/{item_id}", status_code=204, summary="Approve/verify/pass a document, reference or assessment")
async def review_item(tid: UUID, kind: str, item_id: UUID, b: ReviewDecisionIn, u: Principal = Depends(admin_only)) -> None:
    if kind not in _REVIEW_TABLES:
        raise ApiError(404, "not_found", "Unknown item type")
    table, allowed, notes_col = _REVIEW_TABLES[kind]
    if b.status not in allowed:
        raise ApiError(422, "invalid_status", f"Status must be one of {sorted(allowed)}")
    sets, p = ["status = %(st)s"], {"st": b.status, "id": item_id, "t": tid}
    if notes_col and b.notes is not None:
        sets.append(f"{notes_col} = %(n)s"); p["n"] = b.notes
    if kind == "documents":
        sets += ["reviewed_by = %(by)s", "reviewed_at = now()"]; p["by"] = u.id
    if kind == "references":
        sets += ["verified_by = %(by)s", "verified_at = case when %(st)s = 'VERIFIED' then now() end"]; p["by"] = u.id
    if not await execute(u.id, f"update public.{table} set {', '.join(sets)} where id = %(id)s and technician_id = %(t)s", p):
        raise ApiError(404, "not_found", "Item not found")


# ---------- money ----------
@router.get("/payments", summary="Payments, optionally only those awaiting verification")
async def payments(status: str | None = None, limit: int = Query(50, ge=1, le=200), u: Principal = Depends(admin_only)) -> list[dict]:
    w, p = "", {"limit": limit}
    if status:
        w = "where p.status::text = %(st)s"; p["st"] = status.upper()
    return jsonable(await fetch(u.id, f"select p.*, b.reference, tp.full_name as technician_name from public.payments p join public.bookings b on b.id = p.booking_id left join public.profiles tp on tp.id = p.technician_id {w} order by p.paid_at desc limit %(limit)s", p))


@router.post("/payments/{pid}/verify", status_code=204, summary="Verify (creates the commission once) or reject a payment")
async def verify_payment(pid: UUID, b: VerifyPaymentIn, u: Principal = Depends(admin_only)) -> None:
    await rpc(u.id, "verify_payment", p_payment=pid, p_approve=b.approve, p_notes=b.notes)


@router.get("/settlements", summary="Settlement statements")
async def settlements(u: Principal = Depends(admin_only)) -> list[dict]:
    return jsonable(await fetch(u.id, "select s.*, p.full_name as technician_name from public.settlements s left join public.profiles p on p.id = s.technician_id order by s.created_at desc"))


@router.post("/technicians/{tid}/settlements", status_code=201, summary="Net unsettled commissions into a statement")
async def create_settlement(tid: UUID, u: Principal = Depends(admin_only)) -> dict:
    return {"settlement_id": str(await rpc(u.id, "create_settlement", p_tech=tid))}


@router.post("/settlements/{sid}/settle", status_code=204, summary="Mark a statement as settled")
async def settle(sid: UUID, b: SettleIn, u: Principal = Depends(admin_only)) -> None:
    await rpc(u.id, "settle", p_settlement=sid, p_reference=b.reference)


@router.put("/commission", summary="Set the active commission rate (percent of pre-tax amount)")
async def set_commission(b: CommissionIn, u: Principal = Depends(admin_only)) -> dict:
    async with acting(u.id) as c:
        await c.execute("update public.commission_rules set active = false where active")
        await c.execute("insert into public.commission_rules (rate_percent, active, created_by) values (%s, true, %s)", (b.rate_percent, u.id))
    return {"rate_percent": float(b.rate_percent)}


@router.get("/commission", summary="Active commission rule")
async def get_commission(u: Principal = Depends(admin_only)) -> dict:
    return jsonable(await fetch_one(u.id, "select rate_percent, created_at from public.commission_rules where active") or {"rate_percent": None})


# ---------- settings & catalogue ----------
@router.get("/settings", summary="All system settings")
async def settings(u: Principal = Depends(admin_only)) -> list[dict]:
    return jsonable(await fetch(u.id, "select key, value, description, is_public from public.system_settings order by key"))


@router.patch("/settings/{key}", status_code=204, summary="Change a setting")
async def patch_setting(key: str, b: SettingPatch, u: Principal = Depends(admin_only)) -> None:
    if not await execute(u.id, "update public.system_settings set value = %s where key = %s", (Jsonb(b.value), key)):
        raise ApiError(404, "not_found", "Unknown setting")


@router.get("/services", summary="All services including inactive")
async def services(u: Principal = Depends(admin_only)) -> list[dict]:
    return jsonable(await fetch(u.id, "select s.*, c.name as category_name from public.services s join public.service_categories c on c.id = s.category_id order by c.sort_order, s.name"))


@router.post("/services", status_code=201, summary="Add a service (inactive until priced)")
async def add_service(b: ServiceIn, u: Principal = Depends(admin_only)) -> dict:
    return jsonable(await fetch_one(u.id, "insert into public.services (category_id, slug, name, description, booking_type) values (%s,%s,%s,%s,%s) returning id", (b.category_id, b.slug, b.name, b.description, b.booking_type)))


@router.patch("/services/{sid}", status_code=204, summary="Edit price, content or go live (the database requires a price to activate)")
async def patch_service(sid: UUID, b: ServicePatch, u: Principal = Depends(admin_only)) -> None:
    patch = b.model_dump(exclude_unset=True)
    if not patch:
        return
    sets = ", ".join(f"{k} = %({k})s" for k in patch)
    if not await execute(u.id, f"update public.services set {sets} where id = %(id)s", {**patch, "id": sid}):
        raise ApiError(404, "not_found", "Service not found")


@router.patch("/areas/{aid}", status_code=204, summary="Open/close a locality and choose its service categories")
async def patch_area(aid: UUID, b: AreaPatch, u: Principal = Depends(admin_only)) -> None:
    async with acting(u.id) as c:
        if b.enabled is not None:
            await c.execute("update public.service_areas set enabled = %s where id = %s", (b.enabled, aid))
        if b.categories is not None:
            await c.execute("delete from public.service_area_categories where area_id = %s", (aid,))
            for k in b.categories:
                await c.execute("insert into public.service_area_categories (area_id, category_id) values (%s,%s)", (aid, k))


@router.get("/categories", summary="All categories including inactive")
async def categories(u: Principal = Depends(admin_only)) -> list[dict]:
    return jsonable(await fetch(u.id, "select id, slug, name, active, sort_order from public.service_categories order by sort_order"))


@router.patch("/categories/{cid}", status_code=204, summary="Switch a category on or off")
async def patch_category(cid: UUID, active: bool, u: Principal = Depends(admin_only)) -> None:
    if not await execute(u.id, "update public.service_categories set active = %s where id = %s", (active, cid)):
        raise ApiError(404, "not_found", "Category not found")


@router.get("/areas", summary="All localities with the categories they serve")
async def areas(u: Principal = Depends(admin_only)) -> list[dict]:
    return jsonable(await fetch(u.id, "select a.id, a.locality, a.pincode, a.enabled, coalesce(array_agg(sac.category_id) filter (where sac.category_id is not null), '{}') as categories from public.service_areas a left join public.service_area_categories sac on sac.area_id = a.id group by a.id order by a.locality"))


# ---------- support, reviews, audit, users ----------
@router.get("/tickets", summary="All support tickets")
async def tickets(status: str | None = None, u: Principal = Depends(admin_only)) -> list[dict]:
    w, p = "", {}
    if status:
        w = "where t.status::text = %(st)s"; p["st"] = status.upper()
    return jsonable(await fetch(u.id, f"select t.id, t.kind, t.category, t.subject, t.status, t.booking_id, t.created_at, p.full_name as customer from public.support_tickets t left join public.profiles p on p.id = t.user_id {w} order by t.created_at desc", p))


@router.patch("/tickets/{tid}", status_code=204, summary="Update status, resolution or assignee")
async def update_ticket(tid: UUID, b: TicketUpdateIn, u: Principal = Depends(admin_only)) -> None:
    await rpc(u.id, "admin_update_ticket", p_ticket=tid, p_status=b.status, p_resolution=b.resolution, p_assigned_to=b.assigned_to)


@router.patch("/reviews/{rid}", status_code=204, summary="Hide or restore a review (moderation)")
async def moderate_review(rid: UUID, visible: bool, u: Principal = Depends(admin_only)) -> None:
    if not await execute(u.id, "update public.reviews set status = %s where id = %s", ("VISIBLE" if visible else "HIDDEN", rid)):
        raise ApiError(404, "not_found", "Review not found")


@router.get("/audit-logs", summary="Who changed what (newest first)")
async def audit(entity: str | None = None, limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0), u: Principal = Depends(admin_only)) -> list[dict]:
    w, p = "", {"limit": limit, "offset": offset}
    if entity:
        w = "where entity = %(e)s"; p["e"] = entity
    return jsonable(await fetch(u.id, f"select id, actor_id, action, entity, entity_id, details, created_at from public.audit_logs {w} order by id desc limit %(limit)s offset %(offset)s", p))


@router.get("/users", summary="Users and their roles")
async def users(q: str | None = Query(None, max_length=60), limit: int = Query(50, ge=1, le=200), u: Principal = Depends(admin_only)) -> list[dict]:
    like = f"%{(q or '').replace('%', '')}%"
    async with owner() as c:
        cur = await c.execute("select u.id, u.email, p.full_name, p.phone, coalesce(array_agg(r.role::text) filter (where r.role is not null), '{}') as roles from auth.users u left join public.profiles p on p.id = u.id left join public.user_roles r on r.user_id = u.id where %s = '%%%%' or u.email ilike %s or p.full_name ilike %s group by u.id, p.full_name, p.phone order by u.email limit %s", (like if False else '%%', like, like, limit))
        return jsonable(await cur.fetchall())


@router.put("/users/{uid}/roles", status_code=204, summary="Grant a role (roles cannot be self-assigned)")
async def grant_role(uid: UUID, b: RoleIn, u: Principal = Depends(admin_only)) -> None:
    async with owner() as c:
        if not await (await c.execute("select 1 from auth.users where id = %s", (uid,))).fetchone():
            raise ApiError(404, "not_found", "User not found")
        await c.execute("insert into public.user_roles (user_id, role) values (%s, %s) on conflict do nothing", (uid, b.role))
        await c.execute("select public._audit('grant_role', 'user_roles', %s, jsonb_build_object('role', %s::text, 'by', %s::text))", (str(uid), b.role, str(u.id)))


@router.delete("/users/{uid}/roles/{role}", status_code=204, summary="Revoke a role")
async def revoke_role(uid: UUID, role: str, u: Principal = Depends(admin_only)) -> None:
    if role not in ("CUSTOMER", "TECHNICIAN", "ADMIN"):
        raise ApiError(422, "invalid_role", "Unknown role")
    if uid == u.id and role == "ADMIN":
        raise ApiError(409, "conflict", "You cannot remove your own admin role.")
    async with owner() as c:
        await c.execute("delete from public.user_roles where user_id = %s and role = %s", (uid, role))
        await c.execute("select public._audit('revoke_role', 'user_roles', %s, jsonb_build_object('role', %s::text, 'by', %s::text))", (str(uid), role, str(u.id)))
