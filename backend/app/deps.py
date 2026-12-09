from dataclasses import dataclass, field
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .db import owner
from .errors import ApiError
from .security import decode_access_token

bearer = HTTPBearer(auto_error=False, description="Access token from POST /api/v1/auth/login")


@dataclass
class Principal:
    id: UUID
    email: str | None
    roles: list[str] = field(default_factory=list)

    def has(self, role: str) -> bool:
        return role in self.roles


async def _load(claims: dict) -> Principal:
    uid = UUID(claims["sub"])
    async with owner() as c:
        cur = await c.execute("select u.email, coalesce(array_agg(r.role::text) filter (where r.role is not null), '{}') as roles from auth.users u left join public.user_roles r on r.user_id = u.id where u.id = %s group by u.email", (uid,))
        row = await cur.fetchone()
    if not row:
        raise ApiError(401, "invalid_token", "Account no longer exists.")
    return Principal(uid, row["email"], list(row["roles"]))


async def optional_user(request: Request, cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Principal | None:
    if cred is None:
        return None
    p = await _load(decode_access_token(cred.credentials))
    from . import scheduler
    await scheduler.maybe_run()
    request.state.user_id = str(p.id)
    return p


async def current_user(p: Principal | None = Depends(optional_user)) -> Principal:
    if p is None:
        raise ApiError(401, "unauthenticated", "Sign in to continue.")
    return p


def require(role: str):
    async def dep(p: Principal = Depends(current_user)) -> Principal:
        if not p.has(role):
            raise ApiError(403, "forbidden", f"{role.title()} access required.")
        return p
    return dep


admin_only = require("ADMIN")
technician_only = require("TECHNICIAN")
