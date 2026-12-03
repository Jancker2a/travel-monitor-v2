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


async def _noop_async():
    return None


@pytest.mark.asyncio
async def test_refresh_cache_endpoint_auth_and_cron_secret(setup_test_db, monkeypatch):
    from httpx import AsyncClient, ASGITransport
    from app.config import settings
    from app.main import app

    monkeypatch.setattr(settings, "CRON_REFRESH_SECRET", "cron-secret-test-value-2026")
    monkeypatch.setattr("app.main._run_precomputed_cache_refresh_bg", lambda: _noop_async())

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r_unauth = await client.post("/api/v2/monitors/refresh-cache")
        assert r_unauth.status_code == 401

        r_bad = await client.post("/api/v2/monitors/refresh-cache", headers={"X-Cron-Secret": "wrong"})
        assert r_bad.status_code == 401

        r_ok = await client.post(
            "/api/v2/monitors/refresh-cache",
            headers={"X-Cron-Secret": "cron-secret-test-value-2026"},
        )
        assert r_ok.status_code == 200
        assert r_ok.json()["status"] == "accepted"


@pytest.mark.asyncio
async def test_run_internal_cron_endpoint_auth_and_cron_secret(setup_test_db, monkeypatch):
    from httpx import AsyncClient, ASGITransport
    from app.config import settings
    from app.main import app

    monkeypatch.setattr(settings, "CRON_REFRESH_SECRET", "cron-secret-test-value-2026")
    monkeypatch.setattr("app.main._run_internal_monitoring_cron_bg", lambda: _noop_async())

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r_unauth = await client.post("/api/v2/monitors/run-cron")
        assert r_unauth.status_code == 401

        r_bad = await client.post("/api/v2/monitors/run-cron", headers={"X-Cron-Secret": "wrong"})
        assert r_bad.status_code == 401

        r_ok = await client.post(
            "/api/v2/monitors/run-cron",
            headers={"X-Cron-Secret": "cron-secret-test-value-2026"},
        )
        assert r_ok.status_code == 200
        assert r_ok.json()["status"] == "accepted"


def test_release_heavy_runtime_memory_clears_caches():
    from app.services.catalog_service import _CATALOG_CACHE
    from app.services.hotel_knowledge_service import HotelKnowledgeService
    from app.services.memory_manager import release_heavy_runtime_memory
    from app.services import arbitrage_service as _arb

    _CATALOG_CACHE["dummy"] = (0.0, None, [], None)
    HotelKnowledgeService._specs_cache = {"Sample": {"beach_line": 1}}
    HotelKnowledgeService._rep_cache = {"Sample": {"pros": ["Great"]}}
    _arb._CHECK24_KB = {"offers": [{"hotel_name": "Sample"}]}

    stats = release_heavy_runtime_memory(clear_showcase=True, clear_kb=True, clear_aliases=True)
    assert isinstance(stats, dict)
    assert "dummy" not in _CATALOG_CACHE
    assert HotelKnowledgeService._specs_cache is None
    assert HotelKnowledgeService._rep_cache is None
    assert _arb._CHECK24_KB is None


