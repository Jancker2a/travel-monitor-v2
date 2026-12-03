"""
Internal Monitoring Cron Service — runs inside the Railway web container over
`postgres.railway.internal` so all database reads/writes incur 0 GB public egress.
"""

from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import text

from app.config import settings
from app.database import AsyncSessionLocal
from app.services.github_dispatch_service import compute_next_dispatch_utc
from app.services.precomputed_cache_service import PrecomputedCacheService

logger = logging.getLogger("travel_monitor_2.internal_cron")

_INTERNAL_CRON_CACHE_KEY = "ops:last_internal_cron"


class InternalCronService:
    """Runs the 2-hourly scrape + cache refresh + alert pipeline inside Railway's private network."""

    _run_lock: Optional[asyncio.Lock] = None

    @classmethod
    def _get_lock(cls) -> asyncio.Lock:
        if cls._run_lock is None:
            cls._run_lock = asyncio.Lock()
        return cls._run_lock

    @classmethod
    async def sync_database_sequences(cls) -> None:
        """Ensures PostgreSQL sequences match MAX(id) to avoid duplicate key errors."""
        try:
            async with AsyncSessionLocal() as session:
                bind = session.bind or session.get_bind()
                dialect = getattr(getattr(bind, "dialect", None), "name", "") or getattr(bind, "name", "")
                if "postgresql" not in str(dialect).lower():
                    return
                logger.info("🔧 [PostgreSQL] Synchronizing primary key sequences with MAX(id)...")
                for table, col in [
                    ("normalized_price_snapshots", "id"),
                    ("price_snapshots", "id"),
                    ("offer_cohorts", "cohort_id"),
                ]:
                    try:
                        await session.execute(
                            text(
                                f"SELECT setval("
                                f"pg_get_serial_sequence('{table}', '{col}'), "
                                f"COALESCE((SELECT MAX({col}) FROM {table}), 0) + 1, false);"
                            )
                        )
                        await session.commit()
                    except Exception as e:
                        logger.warning(f"Sequence sync skipped for '{table}': {e}")
                        await session.rollback()
        except Exception as e:
            logger.warning(f"Sequence sync pre-check skipped: {e}")

    @classmethod
    async def downsample_old_snapshots(cls) -> None:
        """Compacts PostgreSQL price_snapshots older than 30 days to 1 lowest-price daily point per cohort."""
        try:
            async with AsyncSessionLocal() as session:
                bind = session.bind or session.get_bind()
                dialect = getattr(getattr(bind, "dialect", None), "name", "")
                if "postgresql" not in str(dialect).lower():
                    return
                await session.execute(
                    text(
                        """
                        CREATE TEMP TABLE _keep_old_snaps ON COMMIT DROP AS
                        SELECT DISTINCT ON (cohort_id, (recorded_at AT TIME ZONE 'UTC')::date) id
                        FROM price_snapshots
                        WHERE recorded_at < NOW() - INTERVAL '30 days'
                        ORDER BY cohort_id, (recorded_at AT TIME ZONE 'UTC')::date, total_price_pln ASC, recorded_at ASC;
                        """
                    )
                )
                await session.execute(text("CREATE INDEX ON _keep_old_snaps(id);"))
                res = await session.execute(
                    text(
                        """
                        DELETE FROM price_snapshots ps
                        WHERE ps.recorded_at < NOW() - INTERVAL '30 days'
                          AND NOT EXISTS (SELECT 1 FROM _keep_old_snaps k WHERE k.id = ps.id);
                        """
                    )
                )
                await session.commit()
                if res.rowcount:
                    logger.info(f"🧹 Compacted {res.rowcount} >30d duplicate hourly snapshots.")
        except Exception as e:
            logger.warning(f"Snapshot compaction skipped: {e}")

    @classmethod
    async def _was_recently_executed(cls, min_gap_minutes: int = 105) -> bool:
        try:
            async with AsyncSessionLocal() as db:
                cached = await PrecomputedCacheService.get_cached_payload(
                    db, _INTERNAL_CRON_CACHE_KEY, max_age_seconds=min_gap_minutes * 60
                )
                return cached is not None
        except Exception:
            return False

    @classmethod
    async def _mark_executed(cls, status: str, duration_sec: float) -> None:
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            async with AsyncSessionLocal() as db:
                await PrecomputedCacheService.set_cached_payload(
                    db,
                    _INTERNAL_CRON_CACHE_KEY,
                    {"executed_at": now_iso, "status": status, "duration_sec": round(duration_sec, 1)},
                    snapshot_marker=now_iso,
                )
        except Exception as exc:
            logger.debug(f"Could not persist internal cron marker: {exc}")

    @classmethod
    async def run_full_cycle(
        cls,
        force_digest: bool = False,
        run_site_rebuild: bool = False,
        refresh_cache_in_process: bool = True,
        raise_on_all_failed: bool = False,
    ) -> Dict[str, Any]:
        """Executes the complete monitoring, gallery backfill, cache warm, crawler, and alert cycle."""
        lock = cls._get_lock()
        if lock.locked():
            logger.info("⏭️ Internal monitoring cron cycle already running; skipping duplicate trigger.")
            return {"status": "skipped_locked"}

        async with lock:
            start_time = datetime.now(timezone.utc)
            logger.info("==================================================================")
            logger.info(f"🚀 [TRAVEL MONITOR 2.0] Monitoring Cron Started at {start_time.isoformat()}")
            logger.info("==================================================================")

            from app.services.filter_monitor_service import FilterMonitorService
            from app.services.hotel_gallery_service import HotelGalleryService
            from app.services.normalized_crawler import NormalizedCrawlerService
            from app.services.watchlist_service import WatchlistService
            from app.services.dashboard_alert_service import DashboardAlertService
            from app.services.scheduler import scheduler

            await cls.sync_database_sequences()

            # 1. Run Filter Monitors
            logger.info(">>> STEP 1: Running Filter Monitors...")
            monitor_results = []
            monitor_success_count = 0
            try:
                monitor_results = await FilterMonitorService.run_all_hourly_monitors()
                monitor_success_count = sum(1 for r in monitor_results if r.get("status") == "SUCCESS")
                logger.info(
                    f"✅ Filter Monitors completed: {len(monitor_results)} filters processed "
                    f"({monitor_success_count} SUCCESS)."
                )
            except Exception as e:
                logger.error(f"❌ Error in Filter Monitors: {e}", exc_info=True)

            # 1.5 Top up missing photo galleries (lightweight distinct query, no full specs scan)
            logger.info(">>> STEP 1.5: Enriching Missing Hotel Photo Galleries...")
            gal_stats = {"checked": 0, "enriched": 0, "photos_added": 0}
            try:
                async with AsyncSessionLocal() as db:
                    gal_stats = await HotelGalleryService.backfill_active_hotels(db, limit=80, concurrency=8)
                    logger.info(
                        f"✅ Gallery enrichment completed: checked={gal_stats['checked']}, "
                        f"enriched={gal_stats['enriched']}, +{gal_stats['photos_added']} photos."
                    )
            except Exception as e:
                logger.warning(f"⚠️ Non-fatal gallery enrichment error: {e}")

            # 2. Optional Static HTML Dashboard Rebuild (only when explicitly requested in CI)
            if run_site_rebuild:
                logger.info(">>> STEP 2: Rebuilding Static HTML Dashboards & Hotel Series...")
                try:
                    from app.services.site_rebuilder import SiteRebuilderService

                    async with AsyncSessionLocal() as db:
                        rebuild_res = await SiteRebuilderService.rebuild_all(db)
                        logger.info(
                            f"✅ Dashboard Rebuild completed: {len(rebuild_res.get('updated_dashboards', []))} dashboards refreshed."
                        )
                except Exception as e:
                    logger.error(f"❌ Error during dashboard rebuild: {e}", exc_info=True)

            # 2.5 Refresh Precomputed Showcase Caches directly inside Railway's private network
            cache_stats: Dict[str, Any] = {}
            if refresh_cache_in_process:
                logger.info(">>> STEP 2.5: Refreshing Precomputed Showcase Caches (private DB network)...")
                try:
                    async with AsyncSessionLocal() as db:
                        cache_stats = await PrecomputedCacheService.refresh_all_filter_caches(db)
                        logger.info(
                            f"✅ Showcase caches refreshed: {cache_stats.get('filters_refreshed', 0)}/"
                            f"{cache_stats.get('total_filters', 0)} filters."
                        )
                except Exception as e:
                    logger.warning(f"⚠️ Non-fatal showcase cache refresh error: {e}")

            # 3. Run Normalized Benchmark Crawler (1p / 8n, today+20d)
            logger.info(">>> STEP 3: Running Normalized Benchmark Crawler...")
            crawler_total = 0
            try:
                crawler_result = await NormalizedCrawlerService.run_crawler_cycle(max_offers_per_dest=25)
                crawler_total = int(crawler_result.get("total_collected", 0))
                logger.info(f"✅ Normalized Crawler completed: {crawler_total} snapshots collected.")
            except Exception as e:
                logger.error(f"❌ Error in Normalized Crawler: {e}", exc_info=True)

            # 4. Check Watchlist Price Drop Triggers & Dispatch Telegram Alerts
            logger.info(">>> STEP 4: Evaluating Watchlists & Telegram Alerts...")
            alerts_count = 0
            try:
                async with AsyncSessionLocal() as db:
                    alerts = await WatchlistService.check_watchlist_triggers(db)
                    alerts_count = len(alerts or [])
                    if alerts:
                        logger.info(f"🔔 {alerts_count} price drop triggers detected. Dispatching alerts...")
                        for a in alerts:
                            await scheduler._dispatch_telegram_alert(a)
                    else:
                        logger.info("ℹ️ No new price drops below target thresholds.")
            except Exception as e:
                logger.error(f"❌ Error in Watchlist evaluation: {e}", exc_info=True)

            # 5. Dispatch Morning Daily Digest to Telegram Subscribers
            logger.info(">>> STEP 5: Evaluating & Dispatching Daily Digests to Telegram Subscribers...")
            digest_count = 0
            try:
                async with AsyncSessionLocal() as db:
                    digest_results = await DashboardAlertService.dispatch_daily_digests(db, force=force_digest)
                    digest_count = len(digest_results or [])
                    logger.info(f"✅ Daily Digest run completed: {digest_count} processed.")
            except Exception as e:
                logger.error(f"❌ Error in Daily Digest dispatch: {e}", exc_info=True)

            # 6. Daily snapshot compaction (03:xx UTC)
            if start_time.hour == 3:
                logger.info(">>> STEP 6: Running daily >30d snapshot downsampling...")
                await cls.downsample_old_snapshots()

            duration = (datetime.now(timezone.utc) - start_time).total_seconds()
            logger.info("==================================================================")
            logger.info(f"🏁 [TRAVEL MONITOR 2.0] Monitoring Cron Completed in {duration:.1f}s")
            logger.info("==================================================================")

            from app.services.memory_manager import release_heavy_runtime_memory
            release_heavy_runtime_memory(clear_showcase=True, clear_kb=True, clear_aliases=True)

            if monitor_results and monitor_success_count == 0:
                from app.services.telegram_service import TelegramService

                await TelegramService.send_ops_alert(
                    f"🚨 <b>Travel Monitor 2.0 Watchdog</b>\n"
                    f"Все {len(monitor_results)} фильтров завершились с ошибкой или NO_OFFERS в "
                    f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}."
                )
                await cls._mark_executed("all_failed", duration)
                if raise_on_all_failed:
                    raise RuntimeError(
                        f"All {len(monitor_results)} filter monitors failed or returned NO_OFFERS!"
                    )
                return {
                    "status": "all_failed",
                    "filters_total": len(monitor_results),
                    "filters_success": 0,
                    "duration_sec": round(duration, 1),
                }

            await cls._mark_executed("success", duration)
            return {
                "status": "success",
                "filters_total": len(monitor_results),
                "filters_success": monitor_success_count,
                "gallery": gal_stats,
                "cache_refreshed": cache_stats.get("filters_refreshed", 0),
                "crawler_snapshots": crawler_total,
                "watchlist_alerts": alerts_count,
                "digests_processed": digest_count,
                "duration_sec": round(duration, 1),
            }

    @classmethod
    async def run_loop(cls) -> None:
        """Sleeps until each 2-hour :17 UTC slot and executes the monitoring cycle inside Railway."""
        interval_h = max(1, int(settings.GH_DISPATCH_INTERVAL_HOURS or 2))
        logger.info(
            f"🕒 Internal Railway monitoring scheduler active: every {interval_h}h at :17 UTC "
            f"(zero public DB egress via private network)."
        )
        while True:
            try:
                now_utc = datetime.now(timezone.utc)
                next_run = compute_next_dispatch_utc(now_utc, interval_hours=interval_h, minute=17)
                wait_seconds = max(5.0, (next_run - now_utc).total_seconds())
                logger.info(f"⏳ Next internal Railway cron scheduled at {next_run.isoformat()} ({wait_seconds:.0f}s).")
                await asyncio.sleep(wait_seconds)

                if await cls._was_recently_executed(min_gap_minutes=max(30, interval_h * 60 - 15)):
                    logger.info("⏭️ Skipping internal cron slot: another run completed recently.")
                    continue

                await cls.run_full_cycle()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.error(f"⚠️ Internal cron scheduler loop error: {exc}", exc_info=True)
                await asyncio.sleep(60)
