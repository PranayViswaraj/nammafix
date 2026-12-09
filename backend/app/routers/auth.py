from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends

from ..config import get_settings
from ..db import fetch_one, owner, execute
from ..deps import Principal, current_user
from ..errors import ApiError
from ..schemas import ChangePasswordIn, LoginIn, ProfileIn, RefreshIn, RegisterIn, TokenOut
from ..security import hash_password, hash_refresh, make_access_token, new_refresh_token, password_problem, verify_password

router = APIRouter(prefix="/auth", tags=["Auth"])
LOCK_AFTER, LOCK_MINUTES = 5, 15


def _local_only() -> None:
    if get_settings().auth_mode != "local":
        raise ApiError(501, "not_available", "Accounts are managed by Supabase Auth in this deployment.")


async def _issue(uid: UUID, email: str | None, family: UUID | None = None) -> TokenOut:
    s = get_settings(); access, ttl = make_access_token(uid, email)
    raw, h = new_refresh_token()
    async with owner() as c:
        await c.execute("insert into public.app_refresh_tokens (user_id, token_hash, family, expires_at) values (%s,%s,%s,%s)",
                        (uid, h, family or uuid4(), datetime.now(timezone.utc) + timedelta(days=s.refresh_ttl_days)))
    return TokenOut(access_token=access, refresh_token=raw, expires_in=ttl)


@router.post("/register", response_model=TokenOut, status_code=201, summary="Create a customer account")
async def register(b: RegisterIn) -> TokenOut:
    _local_only()
    if (p := password_problem(b.password)):
        raise ApiError(422, "weak_password", p)
    async with owner() as c:
        if await (await c.execute("select 1 from auth.users where lower(email) = lower(%s)", (b.email,))).fetchone():
            raise ApiError(409, "email_taken", "An account with this email already exists.")
        uid = (await (await c.execute("insert into auth.users (email, raw_user_meta_data) values (%s, %s) returning id", (b.email.lower(), '{"full_name": ' + __import__("json").dumps(b.full_name) + "}"))).fetchone())["id"]
        await c.execute("insert into public.app_credentials (user_id, password_hash) values (%s,%s)", (uid, hash_password(b.password)))
        if b.phone:
            await c.execute("update public.profiles set phone = %s where id = %s", (b.phone, uid))
    return await _issue(uid, b.email.lower())


@router.post("/login", response_model=TokenOut, summary="Sign in with email and password")
async def login(b: LoginIn) -> TokenOut:
    _local_only()
    generic = ApiError(401, "invalid_credentials", "Email or password is incorrect.")
    async with owner() as c:
        row = await (await c.execute("select u.id, u.email, k.password_hash, k.failed_attempts, k.locked_until from auth.users u join public.app_credentials k on k.user_id = u.id where lower(u.email) = lower(%s)", (b.email,))).fetchone()
        if not row:
            verify_password(hash_password("x" * 12), b.password)  # equalise timing
            raise generic
        if row["locked_until"] and row["locked_until"] > datetime.now(timezone.utc):
            raise ApiError(429, "account_locked", "Too many failed attempts. Try again in a few minutes.")
        if not verify_password(row["password_hash"], b.password):
            n = row["failed_attempts"] + 1
            await c.execute("update public.app_credentials set failed_attempts = %s, locked_until = %s where user_id = %s",
                            (n, datetime.now(timezone.utc) + timedelta(minutes=LOCK_MINUTES) if n >= LOCK_AFTER else None, row["id"]))
            await c.commit()
            raise generic
        await c.execute("update public.app_credentials set failed_attempts = 0, locked_until = null where user_id = %s", (row["id"],))
    return await _issue(row["id"], row["email"])


@router.post("/refresh", response_model=TokenOut, summary="Rotate a refresh token for a new token pair")
async def refresh(b: RefreshIn) -> TokenOut:
    _local_only()
    h = hash_refresh(b.refresh_token)
    async with owner() as c:
        row = await (await c.execute("select t.id, t.user_id, t.family, t.expires_at, t.revoked_at, u.email from public.app_refresh_tokens t join auth.users u on u.id = t.user_id where t.token_hash = %s for update", (h,))).fetchone()
        if not row:
            raise ApiError(401, "invalid_token", "Invalid refresh token.")
        if row["revoked_at"] is not None:  # reuse of a rotated token: assume theft, revoke the whole family
            await c.execute("update public.app_refresh_tokens set revoked_at = now() where family = %s and revoked_at is null", (row["family"],))
            await c.commit()
            raise ApiError(401, "token_reused", "This session is no longer valid. Please sign in again.")
        if row["expires_at"] < datetime.now(timezone.utc):
            raise ApiError(401, "token_expired", "Session expired. Please sign in again.")
        await c.execute("update public.app_refresh_tokens set revoked_at = now() where id = %s", (row["id"],))
    return await _issue(row["user_id"], row["email"], row["family"])


@router.post("/logout", status_code=204, summary="Revoke a refresh token")
async def logout(b: RefreshIn) -> None:
    async with owner() as c:
        await c.execute("update public.app_refresh_tokens set revoked_at = now() where token_hash = %s and revoked_at is null", (hash_refresh(b.refresh_token),))


@router.get("/me", summary="Current account, roles and profile")
async def me(u: Principal = Depends(current_user)) -> dict:
    prof = await fetch_one(u.id, "select full_name, phone, marketing_consent from public.profiles where id = %s", (u.id,))
    return {"id": str(u.id), "email": u.email, "roles": u.roles, "profile": prof}


@router.patch("/me", summary="Update profile")
async def update_me(b: ProfileIn, u: Principal = Depends(current_user)) -> dict:
    patch = b.model_dump(exclude_none=True)
    if patch:
        sets = ", ".join(f"{k} = %({k})s" for k in patch)
        await execute(u.id, f"update public.profiles set {sets} where id = %(id)s", {**patch, "id": u.id})
    return await me(u)


@router.post("/change-password", status_code=204, summary="Change password (revokes all sessions)")
async def change_password(b: ChangePasswordIn, u: Principal = Depends(current_user)) -> None:
    _local_only()
    if (p := password_problem(b.new_password)):
        raise ApiError(422, "weak_password", p)
    async with owner() as c:
        row = await (await c.execute("select password_hash from public.app_credentials where user_id = %s", (u.id,))).fetchone()
        if not row or not verify_password(row["password_hash"], b.current_password):
            raise ApiError(401, "invalid_credentials", "Current password is incorrect.")
        await c.execute("update public.app_credentials set password_hash = %s, password_changed_at = now() where user_id = %s", (hash_password(b.new_password), u.id))
        await c.execute("update public.app_refresh_tokens set revoked_at = now() where user_id = %s and revoked_at is null", (u.id,))
