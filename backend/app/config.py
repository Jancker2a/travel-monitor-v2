from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import List, Optional

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"

_DEV_SECRET_FALLBACK = "development-secret-key-change-in-production-2026"
_DEV_JWT_FALLBACK = "development-jwt-secret-key-super-entropy-change-in-prod-2026"


class Settings(BaseSettings):
    APP_NAME: str = "Travel Monitor 2.0"
    APP_ENV: str = "development"
    DATABASE_URL: str = f"sqlite+aiosqlite:///{ROOT_DIR / 'travel_monitor_v2.db'}"
    REDIS_URL: Optional[str] = "redis://localhost:6379/0"
    SECRET_KEY: str = _DEV_SECRET_FALLBACK
    JWT_SECRET_KEY: str = _DEV_JWT_FALLBACK
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours access token
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    TELEGRAM_BOT_TOKEN: Optional[str] = None
    ADMIN_EMAIL: Optional[str] = None
    CORS_ORIGINS: str = (
        "https://travel-monitor-v2-production.up.railway.app,"
        "http://localhost:5173,"
        "http://localhost:8000,"
        "http://localhost:8080"
    )
    STALE_DATA_ALERT_HOURS: int = 4
    GH_DISPATCH_TOKEN: Optional[str] = None
    GH_DISPATCH_REPO: str = "Jancker2a/travel-monitor-v2"
    GH_DISPATCH_WORKFLOW: str = "monitoring.yml"
    GH_DISPATCH_INTERVAL_HOURS: int = 2
    CRON_REFRESH_SECRET: Optional[str] = None

    # Live Crawler & Zero-Egress Internal Cron settings
    SCRAPER_TIMEOUT_SECONDS: float = 12.0
    CACHE_SEARCH_TTL_SECONDS: int = 7200  # 2 hours
    ENABLE_BACKGROUND_SCHEDULER: bool = False  # Legacy hourly loop; superseded by 2h InternalCronService
    ENABLE_INTERNAL_MONITORING_CRON: bool = True  # Runs inside Railway over postgres.railway.internal (0 GB egress)
    ENABLE_GITHUB_DISPATCH_CRON: bool = False  # Disabled by default to prevent public Postgres proxy egress

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() == "production"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def validate_production_secrets(self) -> None:
        if not self.is_production:
            return
        if self.JWT_SECRET_KEY == _DEV_JWT_FALLBACK or len(self.JWT_SECRET_KEY.strip()) < 24:
            raise RuntimeError("Insecure JWT_SECRET_KEY configured for production environment.")
        if self.SECRET_KEY == _DEV_SECRET_FALLBACK or len(self.SECRET_KEY.strip()) < 24:
            raise RuntimeError("Insecure SECRET_KEY configured for production environment.")

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def sanitize_db_url(cls, v):
        if not v or not str(v).strip():
            return f"sqlite+aiosqlite:///{ROOT_DIR / 'travel_monitor_v2.db'}"
        return str(v).strip()

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.is_file() else ".env",
        extra="ignore"
    )


settings = Settings()

