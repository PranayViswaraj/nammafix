from uuid import UUID

from fastapi import APIRouter, Depends, Query

from ..db import execute, fetch, fetch_one, jsonable, rpc
from ..deps import Principal, current_user
from ..errors import ApiError
from ..schemas import MessageIn, TicketIn

router = APIRouter(tags=["Account"])


@router.get("/notifications", summary="My notifications (newest first)")
async def notifications(unread: bool = False, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0), u: Principal = Depends(current_user)) -> dict:
    w = "where user_id = %s" + (" and read_at is null" if unread else "")
    items = await fetch(u.id, f"select id, title, body, booking_id, read_at, created_at from public.notifications {w} order by created_at desc limit %s offset %s", (u.id, limit, offset))
    n = await fetch_one(u.id, "select count(*)::int as n from public.notifications where user_id = %s and read_at is null", (u.id,))
    return jsonable({"items": items, "unread": n["n"]})


@router.post("/notifications/read-all", summary="Mark all as read")
async def read_all(u: Principal = Depends(current_user)) -> dict:
    return {"updated": await execute(u.id, "update public.notifications set read_at = now() where user_id = %s and read_at is null", (u.id,))}


@router.post("/notifications/{nid}/read", status_code=204, summary="Mark one as read")
async def read_one(nid: UUID, u: Principal = Depends(current_user)) -> None:
    if not await execute(u.id, "update public.notifications set read_at = now() where id = %s and user_id = %s", (nid, u.id)):
        raise ApiError(404, "not_found", "Notification not found")


@router.post("/tickets", status_code=201, summary="Raise a support ticket or complaint")
async def create_ticket(b: TicketIn, u: Principal = Depends(current_user)) -> dict:
    tid = await rpc(u.id, "create_ticket", p_kind=b.kind, p_category=b.category, p_subject=b.subject, p_body=b.body, p_booking=b.booking_id, p_attachments=[])
    return {"ticket_id": str(tid)}


@router.get("/tickets", summary="My tickets")
async def tickets(u: Principal = Depends(current_user)) -> list[dict]:
    return jsonable(await fetch(u.id, "select id, kind, category, subject, status, booking_id, created_at, updated_at from public.support_tickets where user_id = %s order by created_at desc", (u.id,)))


@router.get("/tickets/{tid}", summary="A ticket with its conversation")
async def ticket(tid: UUID, u: Principal = Depends(current_user)) -> dict:
    t = await fetch_one(u.id, "select * from public.support_tickets where id = %s", (tid,))
    if not t:
        raise ApiError(404, "not_found", "Ticket not found")
    t["messages"] = await fetch(u.id, "select id, author_id, is_staff, body, created_at from public.ticket_messages where ticket_id = %s order by created_at", (tid,))
    return jsonable(t)


@router.post("/tickets/{tid}/messages", status_code=201, summary="Reply on a ticket")
async def reply(tid: UUID, b: MessageIn, u: Principal = Depends(current_user)) -> dict:
    await rpc(u.id, "post_ticket_message", p_ticket=tid, p_body=b.body)
    return {"ok": True}
