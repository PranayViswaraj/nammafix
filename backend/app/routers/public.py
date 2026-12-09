from fastapi import APIRouter, Query

from ..db import fetch, fetch_one, rpc, jsonable

router = APIRouter(tags=["Public catalogue"])


@router.get("/catalogue", summary="Live categories, services and open localities")
async def catalogue() -> dict:
    cats = await fetch(None, "select id, slug, name, description, sort_order from public.service_categories where active order by sort_order")
    svcs = await fetch(None, "select id, category_id, slug, name, description, booking_type, price, inspection_fee, duration_minutes, includes, excludes, prep_notes, warranty_note from public.services where active order by name")
    areas = await fetch(None, "select id, locality, pincode from public.service_areas where enabled order by locality")
    return jsonable({"categories": cats, "services": svcs, "areas": areas})


@router.get("/services/{slug}", summary="One live service with rating and recent reviews")
async def service(slug: str) -> dict:
    from ..errors import ApiError
    s = await fetch_one(None, "select s.*, c.slug as category_slug, c.name as category_name from public.services s join public.service_categories c on c.id = s.category_id where s.slug = %s and s.active", (slug,))
    if not s:
        raise ApiError(404, "not_found", "Service not found or not live yet.")
    s["rating"] = await rpc(None, "service_rating", p_slug=slug)
    s["reviews"] = await rpc(None, "service_reviews", p_slug=slug)
    return jsonable(s)


@router.get("/search", summary="Search live services by name or description")
async def search(q: str = Query(min_length=2, max_length=60), limit: int = Query(8, ge=1, le=25)) -> list[dict]:
    like = "%" + q.replace("%", "").replace("_", "") + "%"
    rows = await fetch(None, "select slug, name, description, booking_type, price, inspection_fee from public.services where active and (name ilike %s or description ilike %s) order by name limit %s", (like, like, limit))
    return jsonable(rows)


@router.get("/coverage", summary="Localities and whether they are open (real data)")
async def coverage() -> list[dict]:
    return jsonable(await rpc(None, "public_coverage"))


@router.get("/stats", summary="Real platform counts for the landing page")
async def stats() -> dict:
    return await rpc(None, "public_stats")


@router.get("/availability", summary="How many eligible technicians could take a slot")
async def availability(service_id: str, area_id: str, start: str) -> dict:
    from datetime import datetime
    from ..errors import ApiError
    try:
        dt = datetime.fromisoformat(start)
    except ValueError as e:
        raise ApiError(422, "validation_error", "start must be an ISO-8601 datetime with timezone") from e
    n = await rpc(None, "available_technician_count", p_service=service_id, p_area=area_id, p_start=dt)
    return {"available": n > 0, "technicians": n}


@router.get("/settings/public", summary="Public settings (support contact, hours)")
async def public_settings() -> dict:
    rows = await fetch(None, "select key, value from public.system_settings where is_public")
    return {r["key"]: r["value"] for r in rows}
