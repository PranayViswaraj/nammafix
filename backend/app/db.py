"""Database access. Every user-facing call runs inside a transaction as the Postgres role `authenticated`
(or `anon`) with the caller's id in the JWT claims, so Row Level Security and the SECURITY DEFINER rules in the
database apply exactly as they do for Supabase clients. The API never re-implements business rules."""
from __future__ import annotations

import json
import re
from contextlib import asynccontextmanager
from datetime import date, datetime
from typing import Any, AsyncIterator
from uuid import UUID

import psycopg
from psycopg import errors as pgerr
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from .config import get_settings
from .errors import ApiError

pool: AsyncConnectionPool | None = None
_IDENT = re.compile(r"^[a-z][a-z0-9_]*$")
# parameters that need an explicit type because an empty list / null would otherwise be ambiguous
_CASTS = {"p_photos": "text[]", "p_attachments": "text[]", "p_items": "jsonb", "p_start": "timestamptz", "p_from": "date", "p_to": "date"}


async def open_pool() -> None:
    global pool
    if pool is not None:
        return
    s = get_settings()
    pool = AsyncConnectionPool(s.database_url, min_size=1, max_size=s.pool_max, kwargs={"row_factory": dict_row, "autocommit": False, "prepare_threshold": None}, open=False)
    await pool.open(wait=True, timeout=15)


async def close_pool() -> None:
    global pool
    if pool:
        await pool.close()
        pool = None


def translate(e: Exception) -> ApiError:
    """Map database errors to clean HTTP errors. The database's own message is the user-facing message."""
    msg = (getattr(getattr(e, "diag", None), "message_primary", None) or str(e)).strip()
    if isinstance(e, pgerr.InsufficientPrivilege):
        return ApiError(403, "forbidden", "You do not have permission to do this." if "row-level" in msg or "permission" in msg else msg)
    if isinstance(e, pgerr.RaiseException):
        low = msg.lower()
        if low.startswith("login required"):
            return ApiError(401, "unauthenticated", msg)
        if "admins only" in low or "required" in low and "technician" in low:
            return ApiError(403, "forbidden", msg)
        if "not found" in low:
            return ApiError(404, "not_found", msg)
        if "already" in low or "too many" in low or "duplicate" in low:
            return ApiError(409, "conflict", msg)
        return ApiError(400, "rule_violation", msg)
    if isinstance(e, pgerr.UniqueViolation):
        return ApiError(409, "conflict", "That record already exists.")
    if isinstance(e, (pgerr.CheckViolation, pgerr.NotNullViolation, pgerr.InvalidTextRepresentation, pgerr.StringDataRightTruncation, pgerr.NumericValueOutOfRange)):
        detail = getattr(getattr(e, "diag", None), "constraint_name", None)
        return ApiError(422, "invalid_data", f"Value rejected by database rule{f' ({detail})' if detail else ''}.")
    if isinstance(e, pgerr.ForeignKeyViolation):
        return ApiError(422, "invalid_reference", "A referenced record does not exist.")
    return ApiError(500, "database_error", "Unexpected database error.")


@asynccontextmanager
async def acting(user_id: UUID | str | None) -> AsyncIterator[psycopg.AsyncConnection]:
    """Transaction as `authenticated` (user) or `anon` (None)."""
    await open_pool()  # lazy: serverless hosts may not run the lifespan hook
    assert pool is not None
    async with pool.connection() as conn:
        try:
            if user_id is None:
                await conn.execute("set local role anon")
            else:
                uid = str(user_id)
                await conn.execute("set local role authenticated")
                await conn.execute("select set_config('request.jwt.claim.sub', %s, true), set_config('request.jwt.claims', %s, true)", (uid, json.dumps({"sub": uid, "role": "authenticated"})))
            yield conn
            await conn.commit()
        except ApiError:
            await conn.rollback()
            raise
        except psycopg.Error as e:
            await conn.rollback()
            raise translate(e) from e
        except Exception:
            await conn.rollback()
            raise


@asynccontextmanager
async def owner() -> AsyncIterator[psycopg.AsyncConnection]:
    """Privileged connection for API-owned tables (credentials, tokens, idempotency) and scheduled jobs. Never returned to clients."""
    await open_pool()
    assert pool is not None
    async with pool.connection() as conn:
        try:
            yield conn
            await conn.commit()
        except psycopg.Error as e:
            await conn.rollback()
            raise translate(e) from e
        except Exception:
            await conn.rollback()
            raise


def _adapt(v: Any) -> Any:
    if isinstance(v, (dict,)) or (isinstance(v, list) and v and isinstance(v[0], dict)):
        return Jsonb(v)
    if isinstance(v, str) and len(v) == 36:
        try:
            return UUID(v)
        except ValueError:
            return v
    return v


async def rpc(user_id: UUID | str | None, fn: str, **kwargs: Any) -> Any:
    """Call public.<fn>(named => value). Scalar results are unwrapped; set-returning functions return a list of dicts."""
    if not _IDENT.match(fn) or any(not _IDENT.match(k) for k in kwargs):
        raise ApiError(400, "bad_request", "Invalid function call")
    args = {k: v for k, v in kwargs.items()}
    placeholders = ", ".join(f"{k} => %({k})s{('::' + _CASTS[k]) if k in _CASTS else ''}" for k in args)
    params = {k: _adapt(v) for k, v in args.items()}
    async with acting(user_id) as c:
        cur = await c.execute(f"select * from public.{fn}({placeholders})", params)
        rows = await cur.fetchall()
    if len(rows) == 1 and list(rows[0].keys()) == [fn]:
        return rows[0][fn]
    return rows


async def fetch(user_id: UUID | str | None, sql: str, params: dict[str, Any] | tuple | None = None) -> list[dict[str, Any]]:
    async with acting(user_id) as c:
        cur = await c.execute(sql, params)
        return await cur.fetchall()


async def fetch_one(user_id: UUID | str | None, sql: str, params: dict[str, Any] | tuple | None = None) -> dict[str, Any] | None:
    rows = await fetch(user_id, sql, params)
    return rows[0] if rows else None


async def execute(user_id: UUID | str | None, sql: str, params: dict[str, Any] | tuple | None = None) -> int:
    async with acting(user_id) as c:
        cur = await c.execute(sql, params)
        return cur.rowcount


def jsonable(o: Any) -> Any:
    from decimal import Decimal
    if isinstance(o, dict):
        return {k: jsonable(v) for k, v in o.items()}
    if isinstance(o, list):
        return [jsonable(v) for v in o]
    if isinstance(o, Decimal):
        return float(o)
    if isinstance(o, (datetime, date)):
        return o.isoformat()
    if isinstance(o, UUID):
        return str(o)
    return o
