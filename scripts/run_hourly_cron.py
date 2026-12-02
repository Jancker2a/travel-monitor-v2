#!/usr/bin/env python3
"""
CI / Production Hourly Cron Runner for Travel Monitor 2.0.

Executed periodically by GitHub Actions (cron: "17 * * * *") or systemd/cron:
1. Scrapes active curated & custom filter monitors into travel_monitor_v2.db
2. Crawls normalized standard benchmarks (1 adult / 8 nights, today+20d)
3. Evaluates user Watchlists and dispatches Telegram price drop alerts
"""

import asyncio
import logging
import os
import sys
from datetime import datetime, timezone

# Ensure backend and repo root are on sys.path
repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if repo_root not in sys.path:
    sys.path.insert(0, repo_root)

backend_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if backend_path not in sys.path:
    sys.path.insert(0, backend_path)

from sqlalchemy import text
from app.database import AsyncSessionLocal
from app.services.filter_monitor_service import FilterMonitorService
from app.services.site_rebuilder import SiteRebuilderService
from app.services.normalized_crawler import NormalizedCrawlerService
from app.services.watchlist_service import WatchlistService
from app.services.dashboard_alert_service import DashboardAlertService
from app.services.scheduler import scheduler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("travel_monitor_2.cron")


async def downsample_old_snapshots():
    """Compacts PostgreSQL price_snapshots older than 30 days to 1 lowest-price daily point per cohort."""
    try:
        async with AsyncSessionLocal() as session:
            bind = session.bind or session.get_bind()
            dialect = getattr(getattr(bind, "dialect", None), "name", "")
            if "postgresql" not in str(dialect).lower():
                return
            await session.execute(text("""
                CREATE TEMP TABLE _keep_old_snaps ON COMMIT DROP AS
                SELECT DISTINCT ON (cohort_id, (recorded_at AT TIME ZONE 'UTC')::date) id
                FROM price_snapshots
                WHERE recorded_at < NOW() - INTERVAL '30 days'
                ORDER BY cohort_id, (recorded_at AT TIME ZONE 'UTC')::date, total_price_pln ASC, recorded_at ASC;
            """))
            await session.execute(text("CREATE INDEX ON _keep_old_snaps(id);"))
            res = await session.execute(text("""
                DELETE FROM price_snapshots ps
                WHERE ps.recorded_at < NOW() - INTERVAL '30 days'
                  AND NOT EXISTS (SELECT 1 FROM _keep_old_snaps k WHERE k.id = ps.id);
            """))
            await session.commit()
            if res.rowcount:
                logger.info(f"🧹 Compacted {res.rowcount} >30d duplicate hourly snapshots.")
    except Exception as e:
        logger.warning(f"Snapshot compaction skipped: {e}")


async def sync_database_sequences():
    """Ensures PostgreSQL sequences match MAX(id) to avoid duplicate key errors."""
    try:
        async with AsyncSessionLocal() as session:
            bind = session.bind or session.get_bind()
            dialect = getattr(bind, "name", "")
            if not dialect and hasattr(bind, "dialect"):
                dialect = bind.dialect.name
            if "postgresql" in str(dialect).lower():
                logger.info("🔧 [PostgreSQL] Synchronizing primary key sequences with MAX(id)...")
                for table, col in [("normalized_price_snapshots", "id"), ("price_snapshots", "id"), ("offer_cohorts", "cohort_id")]:
                    try:
                        await session.execute(text(f"""
                            SELECT setval(
                                pg_get_serial_sequence('{table}', '{col}'),
                                COALESCE((SELECT MAX({col}) FROM {table}), 0) + 1,
                                false
                            );
                        """))
                        await session.commit()
                        logger.info(f"✅ Sequence synchronized for '{table}'.")
                    except Exception as e:
                        logger.warning(f"Sequence sync skipped for '{table}': {e}")
                        await session.rollback()
    except Exception as e:
        logger.warning(f"Sequence sync pre-check skipped: {e}")


async def main():
    start_time = datetime.now(timezone.utc)
    logger.info("==================================================================")
    logger.info(f"🚀 [TRAVEL MONITOR 2.0] Hourly Cron Execution Started at {start_time.isoformat()}")
    logger.info("==================================================================")

    # 0. Sync DB Sequences (PostgreSQL safety)
    await sync_database_sequences()

    # 0.5 Ingest latest canonical V1 data from Git repository into PostgreSQL
    logger.info(">>> STEP 0.5: Ingesting latest canonical V1 data from Git into PostgreSQL...")
    try:
        from scripts.sync_v1_main_to_pg import run_sync
        await run_sync()
        logger.info("✅ V1 -> PostgreSQL synchronization completed successfully.")
    except Exception as e:
        logger.error(f"⚠️ V1 sync skipped or encountered non-fatal error: {e}", exc_info=True)

    # 1. Run Hourly Filter Monitors
    logger.info(">>> STEP 1: Running Hourly Filter Monitors...")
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

    # 1.5 Top up missing photo galleries for newly entered / single-photo active hotels
    logger.info(">>> STEP 1.5: Enriching Missing Hotel Photo Galleries...")
    try:
        from app.services.hotel_gallery_service import HotelGalleryService

        async with AsyncSessionLocal() as db:
            gal_stats = await HotelGalleryService.backfill_active_hotels(db, limit=80, concurrency=8)
            logger.info(
                f"✅ Gallery enrichment completed: checked={gal_stats['checked']}, "
                f"enriched={gal_stats['enriched']}, +{gal_stats['photos_added']} photos."
            )
    except Exception as e:
        logger.warning(f"⚠️ Non-fatal gallery enrichment error: {e}")

    # 2. Rebuild Dashboards and Hotel Series for Server & UI
    logger.info(">>> STEP 2: Rebuilding Static HTML Dashboards & Hotel Series...")
    try:
        async with AsyncSessionLocal() as db:
            rebuild_res = await SiteRebuilderService.rebuild_all(db)
            logger.info(f"✅ Dashboard Rebuild completed: {len(rebuild_res.get('updated_dashboards', []))} dashboards refreshed.")
    except Exception as e:
        logger.error(f"❌ Error during dashboard rebuild: {e}", exc_info=True)

    # 2.5 Trigger Railway internal showcase cache refresh (runs over private DB network = 0 GB public egress)
    logger.info(">>> STEP 2.5: Triggering Railway Internal Showcase Cache Refresh...")
    try:
        cron_secret = (os.environ.get("CRON_REFRESH_SECRET") or "").strip()
        refresh_url = os.environ.get(
            "RAILWAY_REFRESH_CACHE_URL",
            "https://travel-monitor-v2-production.up.railway.app/api/v2/monitors/refresh-cache",
        )
        if cron_secret:
            import httpx
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.post(refresh_url, headers={"X-Cron-Secret": cron_secret})
                logger.info(f"✅ Railway internal cache refresh triggered: HTTP {r.status_code} {r.text[:160]}")
        else:
            logger.info("ℹ️ CRON_REFRESH_SECRET not set; skipping remote cache refresh to avoid public DB egress.")
    except Exception as e:
        logger.warning(f"⚠️ Non-fatal remote cache refresh trigger error: {e}")

    # 3. Run Normalized Benchmark Crawler (1p / 8n, today+20d)
    logger.info(">>> STEP 3: Running Normalized Benchmark Crawler...")
    try:
        crawler_result = await NormalizedCrawlerService.run_crawler_cycle(max_offers_per_dest=25)
        logger.info(f"✅ Normalized Crawler completed: {crawler_result.get('total_collected', 0)} snapshots collected.")
    except Exception as e:
        logger.error(f"❌ Error in Normalized Crawler: {e}", exc_info=True)

    # 4. Check Watchlist Price Drop Triggers & Dispatch Telegram Alerts
    logger.info(">>> STEP 4: Evaluating Watchlists & Telegram Alerts...")
    try:
        async with AsyncSessionLocal() as db:
            alerts = await WatchlistService.check_watchlist_triggers(db)
            if alerts:
                logger.info(f"🔔 {len(alerts)} price drop triggers detected. Dispatching alerts...")
                for a in alerts:
                    await scheduler._dispatch_telegram_alert(a)
            else:
                logger.info("ℹ️ No new price drops below target thresholds.")
    except Exception as e:
        logger.error(f"❌ Error in Watchlist evaluation: {e}", exc_info=True)

    # 5. Dispatch Morning Daily Digest to Telegram Subscribers
    logger.info(">>> STEP 5: Evaluating & Dispatching Daily Digests to Telegram Subscribers...")
    try:
        force_digest = os.environ.get("FORCE_DIGEST", "false").lower() in ("true", "1", "yes")
        async with AsyncSessionLocal() as db:
            digest_results = await DashboardAlertService.dispatch_daily_digests(db, force=force_digest)
            logger.info(f"✅ Daily Digest run completed: {len(digest_results)} processed.")
    except Exception as e:
        logger.error(f"❌ Error in Daily Digest dispatch: {e}", exc_info=True)

    # 6. Daily snapshot compaction (03:xx UTC) to keep Railway Postgres footprint compact
    if start_time.hour == 3:
        logger.info(">>> STEP 6: Running daily >30d snapshot downsampling...")
        await downsample_old_snapshots()

    duration = (datetime.now(timezone.utc) - start_time).total_seconds()
    logger.info("==================================================================")
    logger.info(f"🏁 [TRAVEL MONITOR 2.0] Hourly Cron Completed in {duration:.1f}s")
    logger.info("==================================================================")

    if monitor_results and monitor_success_count == 0:
        from app.services.telegram_service import TelegramService
        await TelegramService.send_ops_alert(
            f"🚨 <b>Travel Monitor 2.0 Watchdog</b>\n"
            f"Все {len(monitor_results)} фильтров завершились с ошибкой или NO_OFFERS в {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}."
        )
        raise RuntimeError(
            f"All {len(monitor_results)} filter monitors failed or returned NO_OFFERS!"
        )


if __name__ == "__main__":
    asyncio.run(main())

