"""Generic, RLS-enforced data gateway used by the web app.

The browser asks for rows with a small structured query (table, columns, filters, order, limit). The server validates every
identifier against the database catalogue, builds a parameterised statement and runs it as the caller's Postgres role, so row-level
security decides what is visible or writable. Tables that hold secrets (app_*) are never reachable. Business rules are invoked through
/data/rpc/{fn}, which calls the SECURITY DEFINER functions in the database."""
from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..db import _adapt, acting, jsonable, rpc as db_rpc
from ..deps import Principal, optional_user
from ..errors import ApiError

router = APIRouter(prefix="/data", tags=["Data gateway"])
_IDENT = re.compile(r"^[a-z][a-z0-9_]*$")
_catalogue: dict[str, Any] | None = None


async def catalogue() -> dict[str, Any]:
    """Tables, columns and foreign keys of the public schema, read once from the database."""
    global _catalogue
    if _catalogue is None:
        async with acting(None) as _:  # ensure pool exists
            pass
        from ..db import owner
        async with owner() as c:
            cols = await (await c.execute("select table_name, column_name from information_schema.columns where table_schema='public' order by ordinal_position")).fetchall()
            kinds = await (await c.execute("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','v','p') and (has_any_column_privilege('authenticated', c.oid, 'select,insert,update') or has_table_privilege('authenticated', c.oid, 'delete') or has_any_column_privilege('anon', c.oid, 'select,insert'))")).fetchall()
            fks = await (await c.execute("""select con.conname, cl.relname as child, pl.relname as parent,
                (select array_agg(a.attname order by k.ord) from unnest(con.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.attnum) as ccols,
                (select array_agg(a.attname order by k.ord) from unnest(con.confkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.attnum) as pcols
                from pg_constraint con join pg_class cl on cl.oid=con.conrelid join pg_class pl on pl.oid=con.confrelid join pg_namespace n on n.oid=cl.relnamespace
                where con.contype='f' and n.nspname='public'""")).fetchall()
        tables: dict[str, list[str]] = {k["relname"]: [] for k in kinds if not k["relname"].startswith("app_") and k["relname"] != "idempotency_keys"}
        for r in cols:
            if r["table_name"] in tables:
                tables[r["table_name"]].append(r["column_name"])
        _catalogue = {"tables": tables, "fks": [f for f in fks if f["child"] in tables and f["parent"] in tables]}
    return _catalogue


class Filter(BaseModel):
    col: str
    op: Literal["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in"]
    val: Any = None
    negate: bool = False


class Order(BaseModel):
    col: str
    asc: bool = True


class Query(BaseModel):
    table: str
    op: Literal["select", "insert", "update", "delete"] = "select"
    select: str = "*"
    filters: list[Filter] = Field(default_factory=list, max_length=12)
    order: list[Order] = Field(default_factory=list, max_length=3)
    limit: int | None = Field(default=None, ge=0, le=1000)
    values: dict[str, Any] | list[dict[str, Any]] | None = None
    returning: bool = False
    count: bool = False
    head: bool = False


_OPS = {"eq": "=", "neq": "<>", "gt": ">", "gte": ">=", "lt": "<", "lte": "<=", "like": "like", "ilike": "ilike"}


def _split(s: str) -> list[str]:
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur.strip()); cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur.strip())
    return out


def _check_col(cat: dict, table: str, col: str) -> str:
    if col not in cat["tables"][table]:
        raise ApiError(400, "bad_request", f"Unknown column {table}.{col}")
    return f'"{col}"'


def _relation(cat: dict, base: str, target: str, hint: str | None) -> tuple[str, dict]:
    cands = [f for f in cat["fks"] if (f["child"] == base and f["parent"] == target) or (f["child"] == target and f["parent"] == base)]
    if hint:
        cands = [f for f in cands if f["conname"] == hint] or [f for f in cat["fks"] if f["conname"] == hint and {f["child"], f["parent"]} == {base, target}]
    if len(cands) != 1:
        raise ApiError(400, "bad_request", f"Cannot resolve relation {base} -> {target}")
    f = cands[0]
    return ("one" if f["child"] == base else "many"), f


def build_select(cat: dict, table: str, spec: str, alias: str, depth: int = 0) -> str:
    if depth > 3:
        raise ApiError(400, "bad_request", "Select is nested too deeply")
    parts: list[str] = []
    for item in _split(spec or "*"):
        if item == "*":
            parts.append(f"{alias}.*"); continue
        m = re.match(r"^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:!([a-z_][a-z0-9_]*))?\((.*)\)$", item, re.S)
        if m:
            out_name, target, hint, inner = m.group(1) or m.group(2), m.group(2), m.group(3), m.group(4)
            if target not in cat["tables"]:
                raise ApiError(400, "bad_request", f"Unknown table {target}")
            kind, f = _relation(cat, table, target, hint if hint and hint != "inner" else None)
            sub = f"s{depth}"
            inner_sql = build_select(cat, target, inner, sub, depth + 1)
            if kind == "one":
                cond = " and ".join(f'{sub}."{p}" = {alias}."{c}"' for c, p in zip(f["ccols"], f["pcols"]))
                parts.append(f'(select row_to_json(x) from (select {inner_sql} from public."{target}" {sub} where {cond} limit 1) x) as "{out_name}"')
            else:
                cond = " and ".join(f'{sub}."{c}" = {alias}."{p}"' for c, p in zip(f["ccols"], f["pcols"]))
                parts.append(f"(select coalesce(json_agg(row_to_json(x)), '[]'::json) from (select {inner_sql} from public.\"{target}\" {sub} where {cond}) x) as \"{out_name}\"")
            continue
        m = re.match(r"^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)$", item)
        if not m:
            raise ApiError(400, "bad_request", "Invalid select")
        col = _check_col(cat, table, m.group(2))
        parts.append(f'{alias}.{col}' + (f' as "{m.group(1)}"' if m.group(1) else ""))
    return ", ".join(parts)


def build_where(cat: dict, table: str, filters: list[Filter], alias: str, params: list[Any]) -> str:
    conds = []
    for f in filters:
        col = f"{alias}.{_check_col(cat, table, f.col)}"
        if f.op == "is":
            c = f"{col} is {'not ' if f.negate else ''}{ {None: 'null', True: 'true', False: 'false'}[f.val] }"
        elif f.op == "in":
            if not isinstance(f.val, list):
                raise ApiError(400, "bad_request", "in needs a list")
            params.append([str(v) for v in f.val]); c = f"{col}::text = any(%s)"
            if f.negate:
                c = f"not ({c})"
        else:
            params.append(f.val); c = f"{col} {_OPS[f.op]} %s"
            if f.negate:
                c = f"not ({c})"
        conds.append(c)
    return (" where " + " and ".join(conds)) if conds else ""


@router.post("/query", summary="Run a structured, RLS-enforced query as the signed-in user")
async def query(q: Query, u: Principal | None = Depends(optional_user)) -> dict:
    cat = await catalogue()
    if q.table not in cat["tables"]:
        raise ApiError(404, "not_found", "Unknown table")
    t = q.table; params: list[Any] = []
    if q.op in ("update", "delete") and u is None:
        raise ApiError(401, "unauthenticated", "Sign in to continue.")
    if q.op in ("update", "delete") and not q.filters:
        raise ApiError(400, "bad_request", "A filter is required")
    uid = u.id if u else None
    async with acting(uid) as c:
        if q.op == "select":
            if q.head or q.count:
                where = build_where(cat, t, q.filters, "t", params)
                n = (await (await c.execute(f'select count(*) as n from public."{t}" t{where}', params)).fetchone())["n"]
                if q.head:
                    return {"data": None, "count": n}
            params = []
            sel = build_select(cat, t, q.select, "t")
            where = build_where(cat, t, q.filters, "t", params)
            order = (" order by " + ", ".join(f't.{_check_col(cat, t, o.col)} {"asc" if o.asc else "desc"}' for o in q.order)) if q.order else ""
            limit = f" limit {int(q.limit)}" if q.limit is not None else ""
            rows = await (await c.execute(f'select row_to_json(r) as j from (select {sel} from public."{t}" t{where}{order}{limit}) r', params)).fetchall()
            out = {"data": jsonable([r["j"] for r in rows])}
            if q.count:
                out["count"] = n
            return out
        ret = " returning *" if q.returning else ""
        if q.op == "insert":
            rows = q.values if isinstance(q.values, list) else [q.values or {}]
            if not rows:
                raise ApiError(400, "bad_request", "Nothing to insert")
            cols = list(rows[0].keys())
            if not cols or any(set(r.keys()) != set(cols) for r in rows):
                raise ApiError(400, "bad_request", "Rows must share the same columns")
            qc = ", ".join(_check_col(cat, t, k) for k in cols)
            tuples = []
            for r in rows:
                tuples.append("(" + ", ".join("%s" for _ in cols) + ")"); params.extend(_adapt(r[k]) for k in cols)
            cur = await c.execute(f'insert into public."{t}" ({qc}) values {", ".join(tuples)}{ret}', params)
        elif q.op == "update":
            vals = q.values if isinstance(q.values, dict) else {}
            if not vals:
                raise ApiError(400, "bad_request", "Nothing to update")
            sets = ", ".join(f"{_check_col(cat, t, k)} = %s" for k in vals); params.extend(_adapt(v) for v in vals.values())
            where = build_where(cat, t, q.filters, f'"{t}"', params)
            cur = await c.execute(f'update public."{t}" set {sets}{where}{ret}', params)
        else:
            where = build_where(cat, t, q.filters, f'"{t}"', params)
            cur = await c.execute(f'delete from public."{t}"{where}{ret}', params)
        data = jsonable(await cur.fetchall()) if q.returning else None
        return {"data": data, "affected": cur.rowcount}


@router.post("/rpc/{fn}", summary="Call a database function (business rule) as the signed-in user")
async def call(fn: str, args: dict[str, Any] | None = None, u: Principal | None = Depends(optional_user)) -> dict:
    if not _IDENT.match(fn) or fn.startswith(("app_", "_")):
        raise ApiError(400, "bad_request", "Invalid function")
    return {"data": jsonable(await db_rpc(u.id if u else None, fn, **(args or {})))}
