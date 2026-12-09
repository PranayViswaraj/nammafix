from fastapi import APIRouter, Response

from .. import db
from ..db import owner
from ..middleware import metrics
from ..scheduler import last_run

router = APIRouter(tags=["Operations"], include_in_schema=True)


@router.get("/health", summary="Liveness: the process is up")
async def health() -> dict:
    return {"status": "ok"}


@router.get("/ready", summary="Readiness: database reachable and schema present")
async def ready(response: Response) -> dict:
    try:
        async with owner() as c:
            row = await (await c.execute("select to_regclass('public.bookings') is not null as schema_ok, (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_booking') as fn")).fetchone()
        ok = bool(row["schema_ok"]) and row["fn"] > 0
    except Exception:
        ok = False
    if not ok:
        response.status_code = 503
    return {"status": "ready" if ok else "not_ready", "database": ok, "scheduler": last_run}


@router.get("/metrics", summary="Prometheus metrics", response_class=Response)
async def prometheus() -> Response:
    return Response(metrics.render(), media_type="text/plain; version=0.0.4")
