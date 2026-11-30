#!/usr/bin/env python3
"""
Backfills multi-photo hotel galleries in PostgreSQL `hotels.specs['gallery_photos']`
for all existing hotels that currently have 0 or 1 image.

Strategy:
1. Optional `--clear-stale-checks`: clears `gallery_checked_at` on hotels that still have <= 1 image
   (for retrying previous timeouts/rate-limits).
2. Syncs any existing `hotel_galleries_kb.json` galleries cleanly into Postgres `hotels.specs`.
3. Sweeps Fly.pl JSON Search API (`/api/fqs/v1/offers/search`) across main destinations
   (`imagesUrl` returns up to 20+ full-res photos per offer without hitting HTML rate limits),
   matching hotels by canonical Fly.pl slug or clean hotel name.
4. For remaining active hotels still having < 2 photos and a Fly.pl `offer_url`, fetches
   their canonical Fly.pl hotel overview page politely (`concurrency=4`, `timeout=15s`),
   marking `gallery_checked_at` ONLY on successful HTTP 200 responses.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy import select, text
from sqlalchemy.orm.attributes import flag_modified

PROJECT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_DIR / "backend"
if str(PROJECT_DIR) not in sys.path:
    sys.path.insert(0, str(PROJECT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import AsyncSessionLocal, engine
from app.models.hotel import Hotel
from app.services.hotel_gallery_service import (
    DEFAULT_HEADERS,
    MAX_GALLERY_PHOTOS,
    HotelGalleryService,
    merge_hotel_gallery_into_specs,
    normalize_gallery_urls,
    to_canonical_fly_hotel_url,
)
from app.services.hotel_knowledge_service import HotelKnowledgeService
from app.services.live_scraper import slugify

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
logger = logging.getLogger("backfill_galleries")

SEARCH_DESTINATIONS = ("39:", "11:", "14:", "6:", "15:", "3:", "38:", "372:", "44:", "26:")


def _extract_slug_from_url(url: str) -> Optional[str]:
    if not url:
        return None
    m = re.search(r"/wycieczka/[^/]+/([^/?#]+)", url)
    return m.group(1).lower().strip() if m else None


async def sweep_flypl_search_api(
    start_page: int = 1,
    pages_per_dest: int = 20,
    destinations: Tuple[str, ...] = SEARCH_DESTINATIONS,
) -> Tuple[Dict[str, List[str]], Dict[str, List[str]]]:
    """
    Queries Fly.pl JSON Search API across destinations to harvest `imagesUrl` galleries
    keyed by Fly.pl hotel slug and normalized hotel name slug.
    """
    by_fly_slug: Dict[str, List[str]] = {}
    by_name_slug: Dict[str, List[str]] = {}

    headers = {
        **DEFAULT_HEADERS,
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://fly.pl/szukaj-wycieczek/",
    }
    sem = asyncio.Semaphore(4)

    async def _fetch_page(client: httpx.AsyncClient, dest_code: str, page: int) -> List[Dict[str, Any]]:
        async with sem:
            try:
                resp = await client.get(
                    "https://fly.pl/api/fqs/v1/offers/search",
                    params={"destinationLocation[0]": dest_code, "pager[page]": page},
                )
                if resp.status_code == 200:
                    return (resp.json().get("data") or {}).get("offers") or []
            except Exception:
                pass
            return []

    async with httpx.AsyncClient(headers=headers, timeout=httpx.Timeout(12.0)) as client:
        for dest_code in destinations:
            batch_tasks = [_fetch_page(client, dest_code, p) for p in range(start_page, start_page + pages_per_dest)]
            pages_offers = await asyncio.gather(*batch_tasks)
            dest_new = 0
            for offers in pages_offers:
                for o in offers:
                    raw_imgs = o.get("imagesUrl") or []
                    if len(raw_imgs) < 2:
                        continue
                    photos = normalize_gallery_urls(
                        raw_imgs,
                        max_photos=MAX_GALLERY_PHOTOS,
                        primary_url=o.get("thumbnailUrl"),
                    )
                    if len(photos) < 2:
                        continue
                    pub_url = o.get("publicUrl") or ""
                    f_slug = _extract_slug_from_url(pub_url)
                    if f_slug and f_slug not in by_fly_slug:
                        by_fly_slug[f_slug] = photos
                        dest_new += 1
                    h_name = o.get("name") or o.get("unifiedName") or ""
                    if h_name:
                        ns = slugify(h_name)
                        if ns and ns not in by_name_slug:
                            by_name_slug[ns] = photos
            logger.info(
                f"🌐 Search API dest={dest_code}: cumulative slugs={len(by_fly_slug)} (+{dest_new}), names={len(by_name_slug)}"
            )

    return by_fly_slug, by_name_slug


async def run_backfill(
    limit: Optional[int] = None,
    concurrency: int = 4,
    active_only: bool = False,
    force: bool = False,
    clear_stale_checks: bool = False,
    api_start_page: int = 1,
    api_pages: int = 20,
    skip_html: bool = False,
):
    engine.echo = False
    HotelKnowledgeService.load_kb()

    by_fly_slug, by_name_slug = ({}, {})
    if api_pages > 0:
        dests = ("39:", "11:", "14:", "6:", "15:", "44:") if api_start_page > 1 else SEARCH_DESTINATIONS
        by_fly_slug, by_name_slug = await sweep_flypl_search_api(
            start_page=api_start_page,
            pages_per_dest=api_pages,
            destinations=dests,
        )

    async with AsyncSessionLocal() as db:
        hotels = (await db.execute(select(Hotel))).scalars().all()
        url_rows = (
            await db.execute(
                text(
                    """
                    SELECT DISTINCT ON (hotel_id) hotel_id, offer_url
                    FROM offer_cohorts
                    WHERE offer_url IS NOT NULL AND offer_url LIKE 'https://fly.pl/wycieczka/%'
                    ORDER BY hotel_id, last_seen_at DESC NULLS LAST
                    """
                )
            )
        ).fetchall()
        url_by_hid = {r[0]: r[1] for r in url_rows}

        active_ids = set(url_by_hid.keys())
        if active_only:
            active_rows = (await db.execute(text("SELECT DISTINCT hotel_id FROM offer_cohorts"))).fetchall()
            active_ids = {r[0] for r in active_rows}

        kb_synced = 0
        api_synced = 0
        cleared_checks = 0
        need_http: List[Tuple[Hotel, str]] = []

        for h in hotels:
            specs = dict(h.specs) if isinstance(h.specs, dict) else {}
            if clear_stale_checks and "gallery_checked_at" in specs:
                cur_cnt = len(normalize_gallery_urls(specs.get("gallery_photos") or [], primary_url=h.main_image_url))
                if cur_cnt < 2:
                    specs.pop("gallery_checked_at", None)
                    h.specs = specs
                    flag_modified(h, "specs")
                    cleared_checks += 1

            # Pass 1: sync KB galleries
            kb_gal = HotelKnowledgeService._match_entry(
                h.display_name, HotelKnowledgeService._galleries_cache or {}
            )
            kb_urls = normalize_gallery_urls(kb_gal or [])
            if kb_urls and len(normalize_gallery_urls((h.specs or {}).get("gallery_photos") or [])) < len(kb_urls):
                if merge_hotel_gallery_into_specs(h, kb_urls):
                    kb_synced += 1

            # Pass 2: match against Fly.pl Search API sweep by canonical URL slug or hotel slug
            offer_url = url_by_hid.get(h.hotel_id)
            f_slug = _extract_slug_from_url(offer_url or "")
            api_photos = (
                (by_fly_slug.get(f_slug) if f_slug else None)
                or by_name_slug.get(h.hotel_id)
                or by_name_slug.get(slugify(h.display_name or ""))
            )
            if api_photos and len(normalize_gallery_urls((h.specs or {}).get("gallery_photos") or [])) < len(api_photos):
                if merge_hotel_gallery_into_specs(h, api_photos, mark_checked=True):
                    api_synced += 1

            if active_only and h.hotel_id not in active_ids:
                continue

            cur_specs = h.specs if isinstance(h.specs, dict) else {}
            if not force and not clear_stale_checks and cur_specs.get("gallery_checked_at"):
                continue

            cur_gal_cnt = len(
                normalize_gallery_urls(
                    list(cur_specs.get("gallery_photos") or []) + list(kb_urls),
                    primary_url=h.main_image_url,
                )
            )
            if (cur_gal_cnt < 2 or force) and offer_url:
                need_http.append((h, offer_url))

        if kb_synced or api_synced or cleared_checks:
            await db.commit()
            logger.info(
                f"✅ Pre-HTML sync committed: kb_synced={kb_synced}, api_synced={api_synced}, cleared_stale_checks={cleared_checks}"
            )

        if limit:
            need_http = need_http[:limit]

        logger.info(f"📊 Remaining queued for polite HTML fetch: {len(need_http)} hotels (concurrency={concurrency})")

        if not need_http or skip_html:
            return

        sem = asyncio.Semaphore(max(1, concurrency))
        fetched_ok = 0
        enriched_cnt = 0
        added_photos = 0
        failed_http = 0

        async def _fetch_one(client: httpx.AsyncClient, h: Hotel, url: str) -> Tuple[Hotel, bool, List[str]]:
            async with sem:
                ok, photos = await HotelGalleryService.fetch_gallery_with_status(
                    client, url, max_photos=MAX_GALLERY_PHOTOS
                )
                await asyncio.sleep(0.12)
                return h, ok, photos

        batch_size = 40
        async with httpx.AsyncClient(
            headers=DEFAULT_HEADERS,
            timeout=httpx.Timeout(15.0),
            follow_redirects=True,
        ) as client:
            for start in range(0, len(need_http), batch_size):
                chunk = need_http[start : start + batch_size]
                results = await asyncio.gather(*(_fetch_one(client, h, u) for h, u in chunk))
                for h, ok, photos in results:
                    if not ok:
                        failed_http += 1
                        continue
                    fetched_ok += 1
                    before = len(normalize_gallery_urls((h.specs or {}).get("gallery_photos") or [], primary_url=h.main_image_url))
                    changed = merge_hotel_gallery_into_specs(h, photos, mark_checked=True)
                    after = len(normalize_gallery_urls((h.specs or {}).get("gallery_photos") or [], primary_url=h.main_image_url))
                    if changed and after > before:
                        enriched_cnt += 1
                        added_photos += after - before
                await db.commit()
                logger.info(
                    f"💾 Progress {min(start + batch_size, len(need_http))}/{len(need_http)} "
                    f"| ok={fetched_ok}, err={failed_http}, enriched={enriched_cnt} (+{added_photos} photos)"
                )

        logger.info(
            f"🏁 Backfill finished: api_synced={api_synced}, kb_synced={kb_synced}, "
            f"html_ok={fetched_ok}, html_err={failed_http}, html_enriched={enriched_cnt}, +{added_photos} photos"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backfill hotel galleries in Postgres")
    parser.add_argument("--limit", type=int, default=None, help="Max hotels to fetch via HTML fallback")
    parser.add_argument("--concurrency", type=int, default=4, help="Polite parallel HTML fetches")
    parser.add_argument("--active-only", action="store_true", help="Only HTML-fetch hotels in offer_cohorts")
    parser.add_argument("--force", action="store_true", help="Force re-fetch even if checked recently")
    parser.add_argument("--clear-stale-checks", action="store_true", help="Clear gallery_checked_at on <=1 photo hotels")
    parser.add_argument("--api-start-page", type=int, default=1, help="Starting page for Search API sweep")
    parser.add_argument("--api-pages", type=int, default=20, help="Search API pages per destination (0 to skip)")
    parser.add_argument("--skip-html", action="store_true", help="Skip HTML fetching phase")
    args = parser.parse_args()
    asyncio.run(
        run_backfill(
            limit=args.limit,
            concurrency=args.concurrency,
            active_only=args.active_only,
            force=args.force,
            clear_stale_checks=args.clear_stale_checks,
            api_start_page=args.api_start_page,
            api_pages=args.api_pages,
            skip_html=args.skip_html,
        )
    )
