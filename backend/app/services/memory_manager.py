"""
Runtime Memory Manager — prevents Python heap / in-memory cache bloat between 2-hour cron runs.

After `PrecomputedCacheService` persists all showcase payloads to PostgreSQL (`precomputed_cache`),
process-local caches and multi-megabyte JSON KB dicts (~150-250 MB in Python memory) can be safely
released and trimmed back to the OS (`malloc_trim(0)` on Linux glibc).
"""

from __future__ import annotations

import ctypes
import gc
import logging
import sys
from typing import Dict, Optional

logger = logging.getLogger("travel_monitor_2.memory")


def get_process_rss_mb() -> Optional[float]:
    """Reads current resident set size (MB) on Linux containers via /proc/self/statm."""
    try:
        with open("/proc/self/statm", "r", encoding="utf-8") as f:
            parts = f.read().strip().split()
        if len(parts) >= 2:
            rss_pages = int(parts[1])
            page_size = os_page_size()
            return round((rss_pages * page_size) / (1024.0 * 1024.0), 1)
    except Exception:
        pass
    return None


def os_page_size() -> int:
    import os

    try:
        return os.sysconf("SC_PAGE_SIZE")
    except Exception:
        return 4096


def clear_showcase_caches() -> None:
    """Clears all process-local API showcase dicts (PostgreSQL precomputed_cache remains intact)."""
    try:
        from app.services.catalog_service import _CATALOG_CACHE
        from app.services.timeline_service import _TIMELINE_CACHE
        from app.services.oracle_service import _ORACLE_CACHE
        from app.services.arbitrage_service import _ARBITRAGE_CACHE
        from app.services import analytics_service as _as

        _CATALOG_CACHE.clear()
        _TIMELINE_CACHE.clear()
        _ORACLE_CACHE.clear()
        _ARBITRAGE_CACHE.clear()
        _as._TOP_DROPS_CACHE.clear()
        _as._AIRPORT_CACHE.clear()
        _as._TOP10_ANALYTICS_CACHE.clear()
        _as._FILTER_ANALYTICS_CACHE.clear()
        _as._FILTER_DEPARTURES_CACHE.clear()
        _as._EB_CACHE.clear()
        _as._SEASONALITY_CACHE.clear()
        _as._OFFERS_COUNT_CACHE = None
        _as._MARKET_OVERVIEW_CACHE = None
    except Exception as exc:
        logger.debug(f"Showcase cache clear skipped: {exc}")


def _trim_glibc_heap() -> bool:
    if not sys.platform.startswith("linux"):
        return False
    try:
        libc = ctypes.CDLL("libc.so.6")
        libc.malloc_trim(0)
        return True
    except Exception:
        return False


def release_heavy_runtime_memory(
    *,
    clear_showcase: bool = True,
    clear_kb: bool = True,
    clear_aliases: bool = True,
) -> Dict[str, Optional[float]]:
    """Releases heavy in-memory caches, runs GC, and returns freed glibc arenas to the OS."""
    rss_before = get_process_rss_mb()

    if clear_showcase:
        clear_showcase_caches()

    if clear_kb:
        try:
            from app.services.hotel_knowledge_service import HotelKnowledgeService

            HotelKnowledgeService.release_heavy_caches()
        except Exception as exc:
            logger.debug(f"HotelKnowledgeService cache release skipped: {exc}")

        try:
            from app.services import arbitrage_service as _arb

            _arb._CHECK24_KB = None
            _arb._ENTITY_MATCHER = None
        except Exception as exc:
            logger.debug(f"Arbitrage KB release skipped: {exc}")

    if clear_aliases:
        try:
            from app.services import watchlist_service as _wl

            _wl._HOTEL_ALIAS_CACHE.clear()
            _wl._TOKEN_CLUSTER_MAP.clear()
            _wl._ALIAS_CACHE_TS = 0.0
        except Exception as exc:
            logger.debug(f"Alias cache release skipped: {exc}")

    gc.collect()
    trimmed = _trim_glibc_heap()
    rss_after = get_process_rss_mb()

    if rss_before is not None and rss_after is not None:
        logger.info(
            f"🧹 Memory trim complete: RSS {rss_before:.1f} MB -> {rss_after:.1f} MB "
            f"(malloc_trim={trimmed})"
        )
    return {"rss_before_mb": rss_before, "rss_after_mb": rss_after}
