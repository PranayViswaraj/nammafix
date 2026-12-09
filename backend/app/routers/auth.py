from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import hashlib
import json
import secrets

import jwt
from fastapi import APIRouter, Depends

from ..config import get_settings
from ..db import fetch_one, owner, execute
from ..deps import Principal, current_user
from ..errors import ApiError
from .. import mailer
from ..schemas import ChangePasswordIn, ForgotIn, GoogleIn, LoginIn, ProfileIn, RefreshIn, RegisterIn, ResetIn, TokenOut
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
        uid = (await (await c.execute("insert into auth.users (email, raw_user_meta_data) values (%s, %s) returning id", (b.email.lower(), json.dumps({"full_name": b.full_name, "date_of_birth": b.date_of_birth.isoformat() if b.date_of_birth else None, "gender": b.gender})))).fetchone())["id"]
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


def _age(dob) -> int | None:
    from datetime import date
    if not dob:
        return None
    t = date.today()
    return t.year - dob.year - ((t.month, t.day) < (dob.month, dob.day))


@router.get("/me", summary="Current account, roles, profile and unique user id")
async def me(u: Principal = Depends(current_user)) -> dict:
    prof = await fetch_one(u.id, "select public_id, full_name, phone, marketing_consent, date_of_birth, gender, auth_provider from public.profiles where id = %s", (u.id,))
    addr = await fetch_one(u.id, "select count(*)::int as n from public.customer_addresses where user_id = %s", (u.id,))
    prof = prof or {}
    done = {"name": bool(prof.get("full_name")), "phone": bool(prof.get("phone")), "date_of_birth": bool(prof.get("date_of_birth")), "address": bool(addr and addr["n"])}
    return {"id": str(u.id), "email": u.email, "roles": u.roles, "profile": {**prof, "age": _age(prof.get("date_of_birth"))},
            "completeness": {"fields": done, "percent": round(100 * sum(done.values()) / len(done))}}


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


@router.get("/providers", summary="Which sign-in methods are enabled (public)")
async def providers() -> dict:
    return {"password": True, "google_client_id": get_settings().google_client_id or None, "email_reset": mailer.enabled()}


_jwks: "jwt.PyJWKClient | None" = None


def _verify_google(credential: str) -> dict:
    global _jwks
    cid = get_settings().google_client_id
    if not cid:
        raise ApiError(501, "not_available", "Google sign-in is not configured.")
    _jwks = _jwks or jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", cache_keys=True)
    try:
        key = _jwks.get_signing_key_from_jwt(credential).key
        c = jwt.decode(credential, key, algorithms=["RS256"], audience=cid, issuer=["https://accounts.google.com", "accounts.google.com"])
    except Exception as e:  # signature, audience, issuer, expiry, network
        raise ApiError(401, "invalid_token", "Google sign-in could not be verified.") from e
    if not c.get("email") or c.get("email_verified") is not True:
        raise ApiError(401, "email_unverified", "Your Google email address is not verified.")
    return c


@router.post("/google", response_model=TokenOut, summary="Sign in or sign up with a Google ID token")
async def google(b: GoogleIn) -> TokenOut:
    c = _verify_google(b.credential)
    email, sub = c["email"].lower(), c["sub"]
    async with owner() as db:
        row = await (await db.execute("select user_id from public.app_identities where provider = 'google' and subject = %s", (sub,))).fetchone()
        if row:
            uid = row["user_id"]
        else:
            existing = await (await db.execute("select id from auth.users where lower(email) = %s", (email,))).fetchone()
            if existing:  # Google has verified this address, so the identity can be attached to the existing account
                uid = existing["id"]
            else:
                meta = json.dumps({"full_name": (c.get("name") or email.split("@")[0])[:120], "provider": "google"})
                uid = (await (await db.execute("insert into auth.users (email, raw_user_meta_data) values (%s, %s) returning id", (email, meta))).fetchone())["id"]
            await db.execute("insert into public.app_identities (provider, subject, user_id, email) values ('google', %s, %s, %s) on conflict do nothing", (sub, uid, email))
    return await _issue(uid, email)


def _h(t: str) -> str:
    return hashlib.sha256(t.encode()).hexdigest()


@router.post("/forgot", status_code=202, summary="Email a password-reset link (always answers the same, to avoid revealing which emails exist)")
async def forgot(b: ForgotIn) -> dict:
    if not mailer.enabled():
        raise ApiError(501, "not_available", "Password reset by email is not available yet. Please contact support.")
    async with owner() as db:
        u = await (await db.execute("select id, email from auth.users where lower(email) = lower(%s)", (b.email,))).fetchone()
        if u:
            raw = secrets.token_urlsafe(32)
            await db.execute("update public.app_password_resets set used_at = now() where user_id = %s and used_at is null", (u["id"],))
            await db.execute("insert into public.app_password_resets (user_id, token_hash, expires_at) values (%s,%s, now() + interval '30 minutes')", (u["id"], _h(raw)))
    if u:
        link = f"{get_settings().site_url.rstrip('/')}/reset-password?token={raw}"
        await mailer.send(u["email"], "Reset your NammaFix password",
                          f'<p>Use this link within 30 minutes to choose a new password:</p><p><a href="{link}">Reset password</a></p><p>If you did not ask for this, ignore this email.</p>',
                          f"Reset your NammaFix password (valid 30 minutes): {link}\nIf you did not ask for this, ignore this email.")
    return {"message": "If that email has an account, a reset link is on its way."}


@router.post("/reset", status_code=204, summary="Choose a new password with a reset token")
async def reset(b: ResetIn) -> None:
    if (p := password_problem(b.new_password)):
        raise ApiError(422, "weak_password", p)
    async with owner() as db:
        row = await (await db.execute("select id, user_id from public.app_password_resets where token_hash = %s and used_at is null and expires_at > now() for update", (_h(b.token),))).fetchone()
        if not row:
            raise ApiError(400, "invalid_token", "This reset link is invalid or has expired.")
        await db.execute("update public.app_password_resets set used_at = now() where id = %s", (row["id"],))
        await db.execute("insert into public.app_credentials (user_id, password_hash) values (%s,%s) on conflict (user_id) do update set password_hash = excluded.password_hash, password_changed_at = now(), failed_attempts = 0, locked_until = null", (row["user_id"], hash_password(b.new_password)))
        await db.execute("update public.app_refresh_tokens set revoked_at = now() where user_id = %s and revoked_at is null", (row["user_id"],))
