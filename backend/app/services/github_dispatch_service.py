import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import httpx

from app.config import settings
from app.database import AsyncSessionLocal
from app.services.precomputed_cache_service import PrecomputedCacheService

logger = logging.getLogger("travel_monitor_2.gh_dispatch")

_DISPATCH_CACHE_KEY = "ops:last_gh_dispatch"


def compute_next_dispatch_utc(now_utc: datetime, interval_hours: int = 2, minute: int = 17) -> datetime:
    """Returns the next aligned UTC run slot (e.g. 00:17, 02:17, ..., 22:17 UTC)."""
    step = max(1, int(interval_hours or 2))
    base = now_utc.replace(minute=minute, second=0, microsecond=0)
    # Align hour to multiple of step
    aligned_hour = (base.hour // step) * step
    candidate = base.replace(hour=aligned_hour)
    if candidate <= now_utc:
        candidate = candidate + timedelta(hours=step)
    return candidate


class GitHubDispatchService:
    """
    Lightweight 2-hour scheduler running inside the Railway web container.
    Triggers GitHub Actions `workflow_dispatch` on schedule so scraping runs reliably
    on GitHub runners without relying on GitHub's flaky `on: schedule` queue.
    """

    @classmethod
    async def trigger_monitoring_workflow(cls, reason: str = "scheduled_2h") -> Dict[str, Any]:
        token = (settings.GH_DISPATCH_TOKEN or "").strip()
        if not token:
            return {"triggered": False, "reason": "GH_DISPATCH_TOKEN not configured"}

        url = (
            f"https://api.github.com/repos/{settings.GH_DISPATCH_REPO}"
            f"/actions/workflows/{settings.GH_DISPATCH_WORKFLOW}/dispatches"
        )
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        payload = {"ref": "main"}

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)

        if resp.status_code in (201, 204):
            now_iso = datetime.now(timezone.utc).isoformat()
            try:
                async with AsyncSessionLocal() as db:
                    await PrecomputedCacheService.set_cached_payload(
                        db,
                        _DISPATCH_CACHE_KEY,
                        {"dispatched_at": now_iso, "reason": reason},
                        snapshot_marker=now_iso,
                    )
            except Exception as exc:
                logger.debug(f"Could not persist dispatch timestamp: {exc}")
            logger.info(f"🚀 Dispatched GitHub workflow {settings.GH_DISPATCH_WORKFLOW} ({reason}).")
            return {"triggered": True, "status_code": resp.status_code, "dispatched_at": now_iso}

        logger.warning(f"⚠️ GitHub workflow_dispatch failed: HTTP {resp.status_code} {resp.text[:300]}")
        return {"triggered": False, "status_code": resp.status_code, "error": resp.text[:300]}

    @classmethod
    async def _was_recently_dispatched(cls, min_gap_minutes: int = 105) -> bool:
        try:
            async with AsyncSessionLocal() as db:
                cached = await PrecomputedCacheService.get_cached_payload(
                    db, _DISPATCH_CACHE_KEY, max_age_seconds=min_gap_minutes * 60
                )
                return cached is not None
        except Exception:
            return False

    @classmethod
    async def run_dispatch_loop(cls) -> None:
        """Sleeps until each 2-hour :17 UTC slot and triggers GitHub workflow_dispatch."""
        interval_h = max(1, int(settings.GH_DISPATCH_INTERVAL_HOURS or 2))
        logger.info(
            f"🕒 GitHub workflow_dispatch scheduler active: every {interval_h}h at :17 UTC "
            f"({settings.GH_DISPATCH_REPO}/{settings.GH_DISPATCH_WORKFLOW})."
        )
        while True:
            try:
                now_utc = datetime.now(timezone.utc)
                next_run = compute_next_dispatch_utc(now_utc, interval_hours=interval_h, minute=17)
                wait_seconds = max(5.0, (next_run - now_utc).total_seconds())
                logger.info(f"⏳ Next GitHub Actions dispatch scheduled at {next_run.isoformat()} ({wait_seconds:.0f}s).")
                await asyncio.sleep(wait_seconds)

                if await cls._was_recently_dispatched(min_gap_minutes=max(30, interval_h * 60 - 15)):
                    logger.info("ℹ️ Skipping duplicate GitHub dispatch (already triggered recently).")
                    continue

                await cls.trigger_monitoring_workflow(reason="scheduled_2h")
            except asyncio.CancelledError:
                logger.info("🛑 GitHub workflow_dispatch scheduler stopped.")
                break
            except Exception as exc:
                logger.warning(f"⚠️ Error in GitHub dispatch loop: {exc}")
                await asyncio.sleep(60.0)
