#!/usr/bin/env python3
"""
CLI / Fallback Cron Runner for Travel Monitor 2.0.

In production, the 2-hour schedule runs directly inside the Railway container via
`InternalCronService` over `postgres.railway.internal` (0 GB public egress).
This script remains available for manual `workflow_dispatch` or local runs.
"""

import asyncio
import logging
import os
import sys

repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if repo_root not in sys.path:
    sys.path.insert(0, repo_root)

backend_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if backend_path not in sys.path:
    sys.path.insert(0, backend_path)

from app.services.internal_cron_service import InternalCronService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("travel_monitor_2.cron")


async def main():
    # Optional legacy V1 CSV -> PG sync (disabled by default to avoid heavy public PG egress)
    if os.environ.get("RUN_V1_SYNC", "false").lower() in ("true", "1", "yes"):
        logger.info(">>> STEP 0.5: Ingesting latest canonical V1 data from Git into PostgreSQL...")
        try:
            from scripts.sync_v1_main_to_pg import run_sync

            await run_sync()
            logger.info("✅ V1 -> PostgreSQL synchronization completed successfully.")
        except Exception as e:
            logger.error(f"⚠️ V1 sync skipped or encountered non-fatal error: {e}", exc_info=True)

    force_digest = os.environ.get("FORCE_DIGEST", "false").lower() in ("true", "1", "yes")
    run_rebuild = os.environ.get("RUN_SITE_REBUILD", "false").lower() in ("true", "1", "yes")

    # External runs skip in-process showcase cache rebuild and ping Railway over private network instead
    await InternalCronService.run_full_cycle(
        force_digest=force_digest,
        run_site_rebuild=run_rebuild,
        refresh_cache_in_process=False,
        raise_on_all_failed=True,
    )

    cron_secret = (os.environ.get("CRON_REFRESH_SECRET") or "").strip()
    refresh_url = os.environ.get(
        "RAILWAY_REFRESH_CACHE_URL",
        "https://travel-monitor-v2-production.up.railway.app/api/v2/monitors/refresh-cache",
    )
    if cron_secret:
        try:
            import httpx

            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.post(refresh_url, headers={"X-Cron-Secret": cron_secret})
                logger.info(f"✅ Railway internal cache refresh triggered: HTTP {r.status_code} {r.text[:160]}")
        except Exception as e:
            logger.warning(f"⚠️ Non-fatal remote cache refresh trigger error: {e}")


if __name__ == "__main__":
    asyncio.run(main())
