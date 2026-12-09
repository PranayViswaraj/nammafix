import hashlib
import secrets
import time
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .config import get_settings
from .errors import ApiError

_ph = PasswordHasher()
ISS = "nammafix-api"


def hash_password(p: str) -> str:
    return _ph.hash(p)


def verify_password(h: str, p: str) -> bool:
    try:
        return _ph.verify(h, p)
    except (VerificationError, InvalidHashError):
        return False


def password_problem(p: str) -> str | None:
    if len(p) < 10:
        return "Password must be at least 10 characters."
    if p.lower() in {"password123", "qwerty12345", "1234567890", "qwertyuiop"} or len(set(p)) < 5:
        return "That password is too easy to guess."
    if not (any(c.isalpha() for c in p) and any(c.isdigit() for c in p)):
        return "Use both letters and numbers."
    return None


def make_access_token(user_id: UUID, email: str | None) -> tuple[str, int]:
    s = get_settings(); now = int(time.time()); ttl = s.access_ttl_min * 60
    tok = jwt.encode({"iss": ISS, "sub": str(user_id), "email": email, "role": "authenticated", "aud": "authenticated", "iat": now, "exp": now + ttl, "jti": uuid4().hex}, s.jwt_secret, algorithm="HS256")
    return tok, ttl


def decode_access_token(token: str) -> dict:
    s = get_settings()
    try:
        if s.auth_mode == "supabase":
            return jwt.decode(token, s.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")
        return jwt.decode(token, s.jwt_secret, algorithms=["HS256"], audience="authenticated", issuer=ISS)
    except jwt.ExpiredSignatureError as e:
        raise ApiError(401, "token_expired", "Your session has expired. Please sign in again.") from e
    except jwt.PyJWTError as e:
        raise ApiError(401, "invalid_token", "Invalid authentication token.") from e


def new_refresh_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(48)
    return raw, hashlib.sha256(raw.encode()).hexdigest()


def hash_refresh(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
