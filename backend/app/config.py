"""Application configuration using Pydantic settings."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://localhost:5432/ps_ily"
    session_secret: str = "dev-session-secret-change-in-production-32bytes"
    cron_secret: str = "dev-cron-secret-change-in-production"
    environment: str = "development"
    demo_mode: bool = True
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    cookie_secure: bool = False
    session_ttl_seconds: int = 60 * 60 * 24 * 7  # 7 days

    app_base_url: str = "http://127.0.0.1:5173"
    email_mode: str = "auto"  # auto | smtp | resend | outbox | disabled
    resend_api_key: str | None = None
    resend_from_email: str = "P.S. ily <noreply@psily.local>"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None

    @property
    def is_demo_enabled(self) -> bool:
        return self.demo_mode and self.environment.lower() != "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
