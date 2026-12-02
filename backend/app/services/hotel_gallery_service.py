"""
Hotel Gallery Service — Automatic & On-Demand Multi-Photo Enrichment.

Centralizes Fly.pl CDN URL normalization, deduplication across thumbnail/full-res variants,
automatic extraction from both Fly.pl Search API (`imagesUrl`) and canonical hotel pages,
and PostgreSQL `hotels.specs["gallery_photos"]` persistence.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Tuple

import httpx
from sqlalchemy import select, func, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.models.hotel import Hotel

logger = logging.getLogger("travel_monitor_2.gallery")

BAD_IMAGE_MARKERS = (
    "logo",
    "tripadvisor",
    "flag",
    "icon",
    ".svg",
    "be_users",
    "user_upload",
    "przelewy",
    "visa",
    "mastercard",
    "adobestock",
    "kuba-last-minute",
    "images.unsplash.com/photo-1566073771259",
    "images.unsplash.com/photo-1582719478250",
    "images.unsplash.com/photo-1571896349842",
    "images.unsplash.com/photo-1540555700478",
)

GALLERY_RECHECK_DAYS = 7
MAX_GALLERY_PHOTOS = 12

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
}


def canonical_photo_key(url: str) -> str:
    """Normalizes a CDN/image URL into a dedup key invariant across resize params and @webp suffix."""
    if not url:
        return ""
    clean = str(url).replace("\\/", "/").strip()
    if "/plain/" in clean:
        asset = clean.split("/plain/", 1)[1]
    else:
        asset = re.sub(r"^https?://[^/]+", "", clean)
    asset = asset.split("?", 1)[0].split("#", 1)[0]
    if asset.endswith("@webp"):
        asset = asset[:-5]
    return asset.lower().strip()


def clean_photo_url(raw_url: str, upgrade_resolution: bool = True) -> Optional[str]:
    """Cleans escaped characters, filters out logos/icons/placeholders, and upgrades Fly CDN sizing."""
    if not raw_url or not isinstance(raw_url, str):
        return None
    u = raw_url.replace("\\/", "/").split("&quot;")[0].split('"')[0].split("'")[0].strip()
    if not u.startswith(("http://", "https://")):
        return None
    low = u.lower()
    if any(marker in low for marker in BAD_IMAGE_MARKERS):
        return None
    if upgrade_resolution and "cdn-" in low and "fly.pl" in low:
        u = re.sub(r"rs:(?:fit|fill):\d+:\d+", "rs:fit:1280:720", u)
        # Drop duplicate trailing @webp ONLY if normalizing consistency — wait: Fly CDN serves both,
        # keep original URL structure minus trailing artifacts; canonical_photo_key handles dedup.
    return u


def normalize_gallery_urls(
    urls: Iterable[Any],
    max_photos: int = MAX_GALLERY_PHOTOS,
    primary_url: Optional[str] = None,
) -> List[str]:
    """Builds an ordered, deduplicated list of high-resolution gallery URLs."""
    ordered: List[str] = []
    seen_keys = set()

    def _add(item: Any) -> None:
        if len(ordered) >= max_photos:
            return
        raw = item.get("url") if isinstance(item, dict) else item
        cleaned = clean_photo_url(raw)
        if not cleaned:
            return
        key = canonical_photo_key(cleaned)
        if not key or key in seen_keys:
            return
        seen_keys.add(key)
        ordered.append(cleaned)

    if primary_url:
        _add(primary_url)
    for entry in urls or []:
        _add(entry)
        if len(ordered) >= max_photos:
            break
    return ordered


def to_canonical_fly_hotel_url(url: str) -> Optional[str]:
    """Truncates a tokenized Fly.pl offer URL into its permanent canonical hotel overview URL."""
    if not url or "fly.pl/wycieczka/" not in url:
        return None
    m = re.match(r"(https?://[^/]+/wycieczka/[^/]+/[^/]+/)", url)
    if m:
        return m.group(1)
    return url


def extract_photos_from_fly_html(html_text: str, max_photos: int = MAX_GALLERY_PHOTOS) -> List[str]:
    """Extracts high-resolution hotel photos from Fly.pl canonical hotel HTML or embedded JSON."""
    if not html_text:
        return []

    candidates: List[str] = []
    # 1. Standard <img> src / srcset / data-src attributes
    candidates.extend(re.findall(r'<img[^>]+src=["\']([^"\']+)["\'][^>]*>', html_text))
    candidates.extend(re.findall(r'(?:srcset|data-src|data-lazy)=["\']([^"\']+)["\']', html_text, re.IGNORECASE))
    # 2. Direct Fly.pl CDN paths in HTML or embedded Next/SSR JSON state
    candidates.extend(
        re.findall(r"https?://[^\s\"'<>\\]*(?:/plain/|/img/)[^\s\"'<>\\]+", html_text, re.IGNORECASE)
    )
    # Also catch escaped JSON URLs like https:\/\/cdn-1.fly.pl\/...
    candidates.extend(
        u.replace("\\/", "/")
        for u in re.findall(r"https?:\\/\\/[^\s\"'<>]*(?:\\/plain\\/|\\/img\\/)[^\s\"'<>]+", html_text, re.IGNORECASE)
    )

    filtered_urls: List[str] = []
    for raw in candidates:
        for part in raw.split(","):
            token = part.strip().split(" ")[0]
            if not token:
                continue
            low = token.lower()
            if any(
                marker in low
                for marker in (
                    "/plain/",
                    "/img/",
                    "rs:fit:",
                    "rs:fill:",
                )
            ):
                filtered_urls.append(token)

    return normalize_gallery_urls(filtered_urls, max_photos=max_photos)


def merge_hotel_gallery_into_specs(
    hotel: Hotel,
    new_urls: Iterable[Any],
    mark_checked: bool = False,
    max_photos: int = MAX_GALLERY_PHOTOS,
) -> bool:
    """
    Merges new photo URLs into `hotel.specs['gallery_photos']` cleanly without duplicates.
    Returns True if `hotel.specs` or `hotel.main_image_url` changed.
    """
    specs: Dict[str, Any] = dict(hotel.specs) if isinstance(hotel.specs, dict) else {}
    existing_raw = specs.get("gallery_photos") or []
    passport_block = dict(specs.get("passport")) if isinstance(specs.get("passport"), dict) else None
    if not existing_raw and passport_block:
        existing_raw = passport_block.get("gallery_photos") or []

    # Normalize existing entries (may be dicts {label, url} or strings)
    merged = normalize_gallery_urls(
        list(existing_raw) + list(new_urls or []),
        max_photos=max_photos,
        primary_url=hotel.main_image_url,
    )

    existing_norm = normalize_gallery_urls(existing_raw, max_photos=max_photos)
    changed = False

    if len(merged) > len(existing_norm) or (merged and [canonical_photo_key(u) for u in merged] != [canonical_photo_key(u) for u in existing_norm]):
        specs["gallery_photos"] = merged
        if passport_block is not None:
            passport_block["gallery_photos"] = merged
            specs["passport"] = passport_block
        changed = True

    if mark_checked:
        specs["gallery_checked_at"] = datetime.now(timezone.utc).isoformat()
        changed = True

    if changed:
        hotel.specs = specs
        flag_modified(hotel, "specs")

    if merged and not hotel.main_image_url:
        hotel.main_image_url = merged[0]
        changed = True

    return changed


def _was_checked_recently(hotel: Hotel, days: int = GALLERY_RECHECK_DAYS) -> bool:
    specs = hotel.specs if isinstance(hotel.specs, dict) else {}
    raw_ts = specs.get("gallery_checked_at")
    if not raw_ts or not isinstance(raw_ts, str):
        return False
    try:
        dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return (datetime.now(timezone.utc) - dt) < timedelta(days=days)
    except Exception:
        return False


def get_hotel_current_gallery_count(hotel: Hotel, kb_gallery_count: int = 0) -> int:
    """Returns count of distinct valid gallery photos currently known for `hotel`."""
    specs = hotel.specs if isinstance(hotel.specs, dict) else {}
    raw_photos = list(specs.get("gallery_photos") or [])
    if not raw_photos and isinstance(specs.get("passport"), dict):
        raw_photos = list(specs["passport"].get("gallery_photos") or [])
    urls = normalize_gallery_urls(raw_photos, max_photos=MAX_GALLERY_PHOTOS, primary_url=hotel.main_image_url)
    return max(len(urls), kb_gallery_count)


class HotelGalleryService:
    """Service orchestrating automatic & batch gallery enrichment for Travel Monitor hotels."""

    @classmethod
    async def fetch_gallery_with_status(
        cls,
        client: httpx.AsyncClient,
        offer_url: str,
        max_photos: int = MAX_GALLERY_PHOTOS,
    ) -> Tuple[bool, List[str]]:
        """Fetches gallery photos from Fly.pl canonical URL, returning `(http_ok, photos)`."""
        if not offer_url or "fly.pl" not in offer_url.lower():
            return False, []
        canonical = to_canonical_fly_hotel_url(offer_url) or offer_url
        try:
            resp = await client.get(canonical)
            if resp.status_code == 200:
                photos = extract_photos_from_fly_html(resp.text, max_photos=max_photos)
                if len(photos) >= 2:
                    return True, photos
                if canonical != offer_url:
                    resp2 = await client.get(offer_url)
                    if resp2.status_code == 200:
                        photos2 = extract_photos_from_fly_html(resp2.text, max_photos=max_photos)
                        if len(photos2) > len(photos):
                            return True, photos2
                return True, photos
        except Exception as e:
            logger.debug(f"Gallery fetch failed for {canonical}: {e}")
        return False, []

    @classmethod
    async def fetch_gallery_for_url(
        cls,
        client: httpx.AsyncClient,
        offer_url: str,
        max_photos: int = MAX_GALLERY_PHOTOS,
    ) -> List[str]:
        """Fetches gallery photos from Fly.pl canonical hotel overview URL with offer_url fallback."""
        _, photos = await cls.fetch_gallery_with_status(client, offer_url, max_photos=max_photos)
        return photos

    @classmethod
    async def enrich_hotels_from_urls(
        cls,
        db: AsyncSession,
        hotel_urls: Dict[str, str],
        max_hotels: int = 25,
        min_photos: int = 2,
        concurrency: int = 4,
        timeout_sec: float = 12.0,
        force: bool = False,
    ) -> Dict[str, int]:
        """
        Enriches hotels in DB whose gallery has `< min_photos` photos using their Fly.pl URLs.
        Marks `gallery_checked_at` so hotels with genuinely 1 photo aren't re-fetched on every cycle.
        """
        if not hotel_urls or os.environ.get("PYTEST_CURRENT_TEST"):
            return {"checked": 0, "enriched": 0, "photos_added": 0}

        from app.services.hotel_knowledge_service import HotelKnowledgeService

        HotelKnowledgeService.load_kb(load_specs=False, load_rep=False, load_galleries=True, load_images=False)

        target_ids = list(hotel_urls.keys())
        stmt = select(Hotel).where(Hotel.hotel_id.in_(target_ids))
        hotels = (await db.execute(stmt)).scalars().all()

        todo: List[Tuple[Hotel, str]] = []
        for h in hotels:
            if not force and _was_checked_recently(h):
                continue
            kb_gal = HotelKnowledgeService._match_entry(
                h.display_name, HotelKnowledgeService._galleries_cache or {}
            )
            kb_cnt = len(normalize_gallery_urls(kb_gal or []))
            if get_hotel_current_gallery_count(h, kb_gallery_count=kb_cnt) >= min_photos and not force:
                continue
            url = hotel_urls.get(h.hotel_id)
            if url and "fly.pl" in url.lower():
                todo.append((h, url))
            if len(todo) >= max_hotels:
                break

        if not todo:
            return {"checked": 0, "enriched": 0, "photos_added": 0}

        sem = asyncio.Semaphore(max(1, concurrency))
        fetched_results: List[Tuple[Hotel, List[str]]] = []

        async def _worker(client: httpx.AsyncClient, hotel_obj: Hotel, url: str) -> Tuple[Hotel, bool, List[str]]:
            async with sem:
                ok, photos = await cls.fetch_gallery_with_status(client, url)
                return hotel_obj, ok, photos

        async with httpx.AsyncClient(
            headers=DEFAULT_HEADERS,
            timeout=httpx.Timeout(timeout_sec),
            follow_redirects=True,
        ) as client:
            fetched_results = await asyncio.gather(*(_worker(client, h, u) for h, u in todo))

        checked = 0
        enriched = 0
        photos_added = 0
        for h, ok, photos in fetched_results:
            if not ok:
                continue
            checked += 1
            before_cnt = get_hotel_current_gallery_count(h)
            changed = merge_hotel_gallery_into_specs(h, photos, mark_checked=True)
            after_cnt = get_hotel_current_gallery_count(h)
            if changed and after_cnt > before_cnt:
                enriched += 1
                photos_added += max(0, after_cnt - before_cnt)

        if checked > 0:
            try:
                await db.commit()
            except Exception as e:
                logger.warning(f"Failed committing enriched hotel galleries: {e}")
                await db.rollback()

        if enriched:
            logger.info(
                f"📸 Gallery enrichment: checked={checked}, enriched={enriched}, +{photos_added} photos"
            )
        return {"checked": checked, "enriched": enriched, "photos_added": photos_added}

    @classmethod
    async def ensure_hotel_gallery_on_demand(
        cls,
        db: AsyncSession,
        hotel: Optional[Hotel],
        offer_url: Optional[str],
        current_gallery: List[str],
        timeout_sec: float = 3.5,
    ) -> List[str]:
        """
        Lazy fast-path invoked when opening a Hotel Passport that still has <= 1 photo.
        Fetches canonical Fly.pl gallery within `timeout_sec`, saves to Postgres `hotels.specs`,
        and returns the upgraded deduplicated gallery list (or `current_gallery` on fallback).
        """
        if os.environ.get("PYTEST_CURRENT_TEST"):
            return current_gallery
        if not hotel or not offer_url or "fly.pl" not in offer_url.lower():
            return current_gallery
        if len(current_gallery) >= 2 or _was_checked_recently(hotel):
            return current_gallery

        try:
            async with httpx.AsyncClient(
                headers=DEFAULT_HEADERS,
                timeout=httpx.Timeout(timeout_sec),
                follow_redirects=True,
            ) as client:
                ok, fetched = await cls.fetch_gallery_with_status(client, offer_url)
            if ok:
                merge_hotel_gallery_into_specs(hotel, fetched, mark_checked=True)
                await db.commit()
            merged = normalize_gallery_urls(
                list(current_gallery) + fetched,
                max_photos=MAX_GALLERY_PHOTOS,
                primary_url=hotel.main_image_url,
            )
            return merged or current_gallery
        except Exception as e:
            logger.debug(f"On-demand gallery fetch skipped for {hotel.hotel_id}: {e}")
            try:
                await db.rollback()
            except Exception:
                pass
            return current_gallery

    @classmethod
    async def backfill_active_hotels(
        cls,
        db: AsyncSession,
        limit: int = 60,
        concurrency: int = 8,
    ) -> Dict[str, int]:
        """
        Finds active DB hotels (present in `offer_cohorts`) missing multi-photo galleries
        and enriches up to `limit` hotels per run. Safe for hourly cron execution.
        Uses grouped distinct hotel lookup without pulling `Hotel.specs` blobs per cohort row.
        """
        import json as _json
        from app.models.cohort import OfferCohort
        from app.services.hotel_knowledge_service import HotelKnowledgeService

        HotelKnowledgeService.load_kb(load_specs=False, load_rep=False, load_galleries=True, load_images=False)

        # 1. Lightweight grouped lookup (1 row per hotel, NO Hotel.specs/reputation JSON blobs)
        stmt = (
            select(
                Hotel.hotel_id,
                Hotel.display_name,
                Hotel.main_image_url,
                func.min(OfferCohort.offer_url).label("offer_url"),
            )
            .join(OfferCohort, OfferCohort.hotel_id == Hotel.hotel_id)
            .where(OfferCohort.offer_url.isnot(None))
            .where(OfferCohort.offer_url.ilike("%fly.pl/wycieczka/%"))
            .group_by(Hotel.hotel_id, Hotel.display_name, Hotel.main_image_url)
        )
        rows = (await db.execute(stmt)).fetchall()

        kb_miss_rows: List[Tuple[str, str, Optional[str], str, List[str]]] = []
        for hid, disp_name, main_img, url in rows:
            kb_gal = HotelKnowledgeService._match_entry(
                disp_name, HotelKnowledgeService._galleries_cache or {}
            )
            kb_known = normalize_gallery_urls(list(kb_gal or []), primary_url=main_img)
            if len(kb_known) >= 2:
                continue
            kb_miss_rows.append((hid, disp_name, main_img, url, list(kb_gal or [])))

        if not kb_miss_rows:
            return {"checked": 0, "enriched": 0, "photos_added": 0}

        # 2. Check persisted gallery fields only for KB-miss hotels (avoid downloading full specs JSON)
        bind = db.bind or db.get_bind()
        dialect_name = str(getattr(getattr(bind, "dialect", None), "name", "")).lower()
        is_pg = "postgresql" in dialect_name

        specs_meta: Dict[str, Tuple[Optional[str], List[str]]] = {}
        miss_ids = [r[0] for r in kb_miss_rows]
        batch_size = 200
        for i in range(0, len(miss_ids), batch_size):
            batch_ids = miss_ids[i : i + batch_size]
            if is_pg:
                meta_stmt = select(
                    Hotel.hotel_id,
                    text("hotels.specs->>'gallery_checked_at'"),
                    text("hotels.specs->>'gallery_photos'"),
                    text("hotels.specs->'passport'->>'gallery_photos'"),
                ).where(Hotel.hotel_id.in_(batch_ids))
                for m_hid, checked_at_raw, gal_raw, pass_gal_raw in (await db.execute(meta_stmt)).fetchall():
                    combined_raw: List[str] = []
                    for raw_json in (gal_raw, pass_gal_raw):
                        if raw_json:
                            try:
                                parsed = _json.loads(raw_json)
                                if isinstance(parsed, list):
                                    combined_raw.extend(parsed)
                            except Exception:
                                pass
                    specs_meta[m_hid] = (checked_at_raw, combined_raw)
            else:
                meta_stmt = select(Hotel.hotel_id, Hotel.specs).where(Hotel.hotel_id.in_(batch_ids))
                for m_hid, specs in (await db.execute(meta_stmt)).fetchall():
                    specs_d = specs if isinstance(specs, dict) else {}
                    existing_raw = list(specs_d.get("gallery_photos") or [])
                    if not existing_raw and isinstance(specs_d.get("passport"), dict):
                        existing_raw = list(specs_d["passport"].get("gallery_photos") or [])
                    specs_meta[m_hid] = (
                        str(specs_d["gallery_checked_at"]) if specs_d.get("gallery_checked_at") else None,
                        existing_raw,
                    )

        candidate_urls: Dict[str, str] = {}
        now_utc = datetime.now(timezone.utc)
        for hid, disp_name, main_img, url, kb_gal in kb_miss_rows:
            checked_at_raw, existing_raw = specs_meta.get(hid, (None, []))
            if checked_at_raw:
                try:
                    dt = datetime.fromisoformat(str(checked_at_raw).replace("Z", "+00:00"))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    if (now_utc - dt) < timedelta(days=GALLERY_RECHECK_DAYS):
                        continue
                except Exception:
                    pass
            known = normalize_gallery_urls(list(existing_raw) + kb_gal, primary_url=main_img)
            if len(known) < 2:
                candidate_urls[hid] = url
                if len(candidate_urls) >= limit:
                    break

        if not candidate_urls:
            return {"checked": 0, "enriched": 0, "photos_added": 0}

        return await cls.enrich_hotels_from_urls(
            db,
            candidate_urls,
            max_hotels=limit,
            min_photos=2,
            concurrency=concurrency,
        )
