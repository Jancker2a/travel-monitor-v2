import os
import pytest
from sqlalchemy import text
from app.database import AsyncSessionLocal, engine, Base
from app.services.precomputed_cache_service import PrecomputedCacheService


@pytest.mark.asyncio
async def test_precomputed_cache_roundtrip_and_marker(monkeypatch):
    monkeypatch.setenv("FORCE_PRECOMPUTED_CACHE_TEST", "1")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        await db.execute(text("DELETE FROM precomputed_cache WHERE cache_key = 'test:catalog:turkey'"))
        await db.commit()

        await PrecomputedCacheService.set_cached_payload(
            db,
            "test:catalog:turkey",
            [{"hotel_id": "h1", "price": 1999}],
            snapshot_marker="2026-12-01T12:00:00",
        )

        hit = await PrecomputedCacheService.get_cached_payload(
            db,
            "test:catalog:turkey",
            max_age_seconds=3600,
            expected_marker="2026-12-01T12:00:00",
        )
        assert hit is not None
        payload, marker = hit
        assert payload == [{"hotel_id": "h1", "price": 1999}]
        assert marker == "2026-12-01T12:00:00"

        # Mismatched snapshot marker must miss so fresh scrapes invalidate stale showcase cache
        miss = await PrecomputedCacheService.get_cached_payload(
            db,
            "test:catalog:turkey",
            max_age_seconds=3600,
            expected_marker="2026-12-01T13:00:00",
        )
        assert miss is None

        await db.execute(text("DELETE FROM precomputed_cache WHERE cache_key = 'test:catalog:turkey'"))
        await db.commit()
