from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = "postgresql://postgres:postgres@localhost:54322/nammafix"
    auth_mode: str = "local"  # local | supabase
    jwt_secret: str = "dev-only-secret-change-me-dev-only-secret-change-me"
    supabase_jwt_secret: str = ""
    access_ttl_min: int = 30
    refresh_ttl_days: int = 14
    cors_origins: str = "http://127.0.0.1:5199,http://localhost:5199,http://127.0.0.1:5173,http://localhost:5173"
    rate_limit_per_min: int = 120
    auth_rate_limit_per_min: int = 10
    scheduler_enabled: bool = True
    scheduler_interval_sec: int = 60  # raise (e.g. 900) on free databases that sleep when idle
    pool_max: int = 10
    storage_dir: str = ".storage"
    max_upload_mb: int = 5
    # S3-compatible object storage (Neon storage, Cloudflare R2, AWS S3...). When s3_bucket is empty, files go to storage_dir.
    google_client_id: str = ""   # Google OAuth web client id (public). Empty = Google sign-in disabled.
    email_api_key: str = ""      # Resend API key. Empty = email features disabled.
    email_from: str = "NammaFix <onboarding@resend.dev>"
    site_url: str = "https://pranayviswaraj.github.io/nammafix"
    storage_backend: str = "disk"  # disk | db | s3 (s3 is used automatically when s3_bucket is set)
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_region: str = "auto"
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""

    @field_validator("auth_mode")
    @classmethod
    def _mode(cls, v: str) -> str:
        if v not in ("local", "supabase"):
            raise ValueError("AUTH_MODE must be local or supabase")
        return v

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def validate_for_production(self) -> None:
        if self.env == "production":
            if self.auth_mode == "local" and (len(self.jwt_secret) < 32 or self.jwt_secret.startswith("dev-only")):
                raise RuntimeError("JWT_SECRET must be a strong secret in production")
            if self.auth_mode == "supabase" and not self.supabase_jwt_secret:
                raise RuntimeError("SUPABASE_JWT_SECRET is required for AUTH_MODE=supabase")


@lru_cache
def get_settings() -> Settings:
    return Settings()
