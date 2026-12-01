from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, String, Text
from app.database import Base


class PrecomputedCache(Base):
    """Stores precomputed JSON showcase payloads (catalog, analytics, timeline, oracle) in DB."""

    __tablename__ = "precomputed_cache"

    cache_key = Column(String(255), primary_key=True, index=True)
    payload_json = Column(Text, nullable=False)
    snapshot_marker = Column(String(64), nullable=True)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
