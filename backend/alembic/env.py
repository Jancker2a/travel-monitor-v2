import os
import sys
import urllib.parse
from logging.config import fileConfig
from pathlib import Path

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import settings
from app.database import Base
import app.models  # noqa: F401 - register all ORM models on Base.metadata

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _resolve_sync_db_url() -> str:
    raw = os.environ.get("ALEMBIC_DATABASE_URL") or settings.DATABASE_URL
    if raw.startswith("sqlite+aiosqlite://"):
        return raw.replace("sqlite+aiosqlite://", "sqlite://", 1)
    if raw.startswith("postgresql+asyncpg://"):
        raw = raw.replace("postgresql+asyncpg://", "postgresql+psycopg2://", 1)
    elif raw.startswith("postgres://"):
        raw = raw.replace("postgres://", "postgresql+psycopg2://", 1)
    elif raw.startswith("postgresql://") and not raw.startswith("postgresql+"):
        raw = raw.replace("postgresql://", "postgresql+psycopg2://", 1)

    if raw.startswith("postgresql"):
        p = urllib.parse.urlsplit(raw)
        qs = urllib.parse.parse_qs(p.query)
        if "ssl" in qs and "sslmode" not in qs:
            qs["sslmode"] = qs.pop("ssl")
        qs.pop("channel_binding", None)
        if "proxy.rlwy.net" in raw or "neon.tech" in raw:
            qs.setdefault("sslmode", ["require"])
        raw = urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, urllib.parse.urlencode(qs, doseq=True), p.fragment))
    return raw


config.set_main_option("sqlalchemy.url", _resolve_sync_db_url().replace("%", "%%"))


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
