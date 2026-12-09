import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from . import db, errors, scheduler
from .config import get_settings
from .middleware import Core
from .routers import data, files, account, admin, auth, customer, ops, public, reports, technician

logging.basicConfig(level=logging.INFO, format="%(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ANN201
    s = get_settings(); s.validate_for_production()
    await db.open_pool()
    task = scheduler.start()
    yield
    if task:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    await db.close_pool()


DESCRIPTION = """
NammaFix API: a home-services marketplace backend for Chennai.

* **Business rules live in PostgreSQL** (SECURITY DEFINER functions + Row Level Security). This API validates input,
  authenticates, and calls them as the signed-in user, so permissions are enforced by the database itself.
* Roles: `CUSTOMER`, `TECHNICIAN`, `ADMIN`. Admin access is only granted by another admin or directly in SQL.
* Errors share one shape: `{"error": {"code", "message", "details", "request_id"}}`.
"""


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="NammaFix API", version="1.0.0", description=DESCRIPTION, lifespan=lifespan,
                  docs_url="/docs", redoc_url="/redoc", openapi_url="/openapi.json")
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(CORSMiddleware, allow_origins=s.origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"], expose_headers=["X-Request-ID", "Retry-After"], max_age=600)
    app.add_middleware(Core)
    errors.install(app)
    app.include_router(ops.router)
    for r in (auth.router, data.router, files.router, public.router, customer.router, technician.router, account.router, admin.router, reports.router):
        app.include_router(r, prefix="/api/v1")
    return app


app = create_app()
