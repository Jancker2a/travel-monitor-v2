import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger("travel_monitor_2.precomputed_cache")


class PrecomputedCacheService:
    """
    Persistent DB-backed showcase cache for cold starts and rare filters.
    Populated after each hourly cron scrape and on cache misses.
    """

    @staticmethod
    def _is_bypassed() -> bool:
        return bool(
            os.environ.get("PYTEST_CURRENT_TEST")
            and os.environ.get("FORCE_PRECOMPUTED_CACHE_TEST") != "1"
        )

    @classmethod
    async def get_cached_payload(
        cls,
        db: AsyncSession,
        cache_key: str,
        max_age_seconds: int = 5400,
        expected_marker: Optional[str] = None,
    ) -> Optional[Tuple[Any, Optional[str]]]:
        """Returns (payload, snapshot_marker) if a fresh entry exists in precomputed_cache."""
        if cls._is_bypassed():
            return None
        try:
            res = await db.execute(
                text(
                    "SELECT payload_json, snapshot_marker, updated_at "
                    "FROM precomputed_cache WHERE cache_key = :k LIMIT 1"
                ),
                {"k": cache_key},
            )
            row = res.first()
            if not row:
                return None

            payload_json, marker, updated_at = row[0], row[1], row[2]
            if expected_marker is not None and str(marker or "") != str(expected_marker):
                return None

            if updated_at is not None and max_age_seconds > 0:
                if isinstance(updated_at, str):
                    updated_dt = datetime.fromisoformat(updated_at.replace("Z", "+00:00"))
                else:
                    updated_dt = updated_at
                if updated_dt.tzinfo is None:
                    updated_dt = updated_dt.replace(tzinfo=timezone.utc)
                age_sec = (datetime.now(timezone.utc) - updated_dt).total_seconds()
                if age_sec > max_age_seconds:
                    return None

            return json.loads(payload_json), marker
        except Exception as e:
            logger.debug(f"Precomputed cache read skipped for '{cache_key}': {e}")
            return None

    @classmethod
    async def set_cached_payload(
        cls,
        db: AsyncSession,
        cache_key: str,
        payload: Any,
        snapshot_marker: Optional[str] = None,
    ) -> None:
        """Upserts a precomputed JSON payload into precomputed_cache."""
        if cls._is_bypassed():
            return
        try:
            serialized = json.dumps(payload, default=str, ensure_ascii=False)
            now_dt = datetime.now(timezone.utc)
            is_pg = (db.bind.dialect.name == "postgresql") if db.bind else False

            if is_pg:
                await db.execute(
                    text("""
                        INSERT INTO precomputed_cache (cache_key, payload_json, snapshot_marker, updated_at)
                        VALUES (:k, :p, :m, :u)
                        ON CONFLICT (cache_key) DO UPDATE SET
                            payload_json = EXCLUDED.payload_json,
                            snapshot_marker = EXCLUDED.snapshot_marker,
                            updated_at = EXCLUDED.updated_at
                    """),
                    {"k": cache_key, "p": serialized, "m": snapshot_marker, "u": now_dt},
                )
            else:
                await db.execute(
                    text("""
                        INSERT OR REPLACE INTO precomputed_cache (cache_key, payload_json, snapshot_marker, updated_at)
                        VALUES (:k, :p, :m, :u)
                    """),
                    {"k": cache_key, "p": serialized, "m": snapshot_marker, "u": now_dt.isoformat()},
                )
            await db.commit()
        except Exception as e:
            logger.debug(f"Precomputed cache write skipped for '{cache_key}': {e}")
            try:
                await db.rollback()
            except Exception:
                pass

    @classmethod
    async def refresh_all_filter_caches(
        cls,
        db: AsyncSession,
        filter_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Recomputes and persists showcase caches for all canonical filters."""
        from app.services.analytics_service import AnalyticsService
        from app.services.canonical_filters import CANONICAL_FILTERS
        from app.services.catalog_service import CatalogService
        from app.services.memory_manager import clear_showcase_caches, release_heavy_runtime_memory
        from app.services.oracle_service import OracleService
        from app.services.timeline_service import TimelineService

        target_ids = list(filter_ids) if filter_ids is not None else list(CANONICAL_FILTERS.keys())
        clear_showcase_caches()

        refreshed = 0
        errors: List[str] = []
        for fid in target_ids:
            try:
                await CatalogService.get_filter_hotels(db, fid)
                await AnalyticsService.get_filter_analytics(db, fid)
                await AnalyticsService.get_filter_departures(db, fid)
                await TimelineService.get_top10_timeline(db, fid, range_param="all")
                await OracleService.get_filter_oracle(db, fid)
                refreshed += 1
            except Exception as exc:
                logger.warning(f"Showcase cache refresh failed for {fid}: {exc}")
                errors.append(f"{fid}: {exc}")

        # Payloads are persisted in Postgres `precomputed_cache`; drop 39-filter RAM copies + KB dicts
        if filter_ids is None:
            release_heavy_runtime_memory(clear_showcase=True, clear_kb=True, clear_aliases=False)

        return {"filters_refreshed": refreshed, "total_filters": len(target_ids), "errors": errors}
