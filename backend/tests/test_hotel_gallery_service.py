from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.models.hotel import Hotel
from app.schemas.search import SearchDates, SearchDuration, SearchRequest, SearchTravelers
from app.services.hotel_gallery_service import (
    canonical_photo_key,
    extract_photos_from_fly_html,
    merge_hotel_gallery_into_specs,
    normalize_gallery_urls,
)
from app.services.hotel_knowledge_service import HotelKnowledgeService
from app.services.live_scraper import LiveScraperService


def test_normalize_gallery_urls_deduplicates_variants_and_filters_junk():
    urls = [
        "https://cdn-1.fly.pl/_/rs:fill:400:300/plain/ITAK/IMG/H1/abc.webp@webp",
        "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/ITAK/IMG/H1/abc.webp@webp",
        "https://cdn-1.fly.pl/_/rs:fit:1280:720/plain/ITAK/IMG/H1/abc.webp",
        "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/ITAK/IMG/H1/pool.webp@webp",
        "https://cdn-1.fly.pl/_/plain/cms/logo-fly.svg",
        "https://images.unsplash.com/photo-1566073771259-6a8506099945",
        "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/ITAK/IMG/H1/room.webp@webp",
    ]
    norm = normalize_gallery_urls(urls, primary_url=urls[0])
    assert len(norm) == 3
    assert [canonical_photo_key(u) for u in norm] == [
        "itak/img/h1/abc.webp",
        "itak/img/h1/pool.webp",
        "itak/img/h1/room.webp",
    ]
    assert all("rs:fit:1280:720" in u for u in norm)


def test_extract_photos_from_fly_html():
    html = """
    <html><body>
      <img src="https://cdn-1.fly.pl/_/rs:fill:400:300/plain/OREX/IMG/1/a.webp" />
      <img data-src="https://cdn-1.fly.pl/_/rs:fit:800:0/plain/OREX/IMG/1/b.webp@webp" />
      <img src="https://cdn-1.fly.pl/_/plain/logo.png" />
      <script>window.__DATA__={"gallery":["https:\\/\\/cdn-1.fly.pl\\/_/rs:fit:600:400\\/plain\\/OREX\\/IMG\\/1\\/c.webp"]};</script>
    </body></html>
    """
    photos = extract_photos_from_fly_html(html, max_photos=10)
    assert len(photos) == 3
    assert all("rs:fit:1280:720" in u for u in photos)


def test_merge_hotel_gallery_preserves_existing_specs_and_sets_cover():
    hotel = Hotel(
        hotel_id="test-hotel",
        display_name="Test Hotel Resort",
        country="Турция",
        specs={"aliases": ["Old Test Hotel"], "beach_line": 1},
        main_image_url=None,
    )
    changed = merge_hotel_gallery_into_specs(
        hotel,
        [
            "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/T/1.webp",
            "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/T/2.webp",
        ],
    )
    assert changed is True
    assert hotel.specs["aliases"] == ["Old Test Hotel"]
    assert hotel.specs["beach_line"] == 1
    assert len(hotel.specs["gallery_photos"]) == 2
    assert hotel.main_image_url == hotel.specs["gallery_photos"][0]

    dossier = HotelKnowledgeService.get_hotel_dossier(
        hotel_name="Test Hotel Resort",
        main_image_url="https://cdn-1.fly.pl/_/rs:fill:400:300/plain/T/1.webp@webp",
        db_specs=hotel.specs,
    )
    assert len(dossier["gallery_photos"]) == 2


@pytest.mark.asyncio
async def test_fetch_offers_via_api_captures_full_gallery_and_persists_to_db(setup_test_db, monkeypatch):
    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "data": {
                    "count": 1,
                    "offers": [
                        {
                            "name": "Sample Resort & Spa",
                            "total": 5990.0,
                            "departureDate": "2027-01-10",
                            "returnDate": "2027-01-17",
                            "nights": 7,
                            "departureLocation": "Warszawa",
                            "serviceDesc": "All Inclusive",
                            "categoryRating": 50,
                            "thumbnailUrl": "https://cdn-1.fly.pl/_/rs:fill:400:300/plain/OREX/IMG/99/cover.webp@webp",
                            "imagesUrl": [
                                "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/OREX/IMG/99/cover.webp@webp",
                                "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/OREX/IMG/99/pool.webp@webp",
                                "https://cdn-1.fly.pl/_/rs:fit:800:0/plain/OREX/IMG/99/beach.webp@webp",
                            ],
                            "publicUrl": "/wycieczka/egipt,hurghada/sample-resort/p1?departureLocation=Warszawa",
                            "operatorName": "OREX",
                        }
                    ],
                }
            }

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def get(self, url, params=None):
            return FakeResp()

    monkeypatch.setattr("app.services.live_scraper.httpx.AsyncClient", FakeAsyncClient)
    offers, cnt = await LiveScraperService.fetch_offers_via_api(
        "https://fly.pl/szukaj-wycieczek/?destinationLocation=11:&adults=2",
        max_offers=20,
        return_meta=True,
    )
    assert cnt == 1
    assert len(offers) == 1
    assert len(offers[0]["gallery_photos"]) == 3

    async with setup_test_db() as db:
        dep = date.today() + timedelta(days=14)
        req = SearchRequest(
            destination="egypt",
            filter_id="egypt_7_10",
            dates=SearchDates(start_date_min=dep, start_date_max=dep + timedelta(days=3)),
            duration=SearchDuration(min_nights=7, max_nights=10),
            travelers=SearchTravelers(adults=2, children=1),
        )
        await LiveScraperService.process_and_persist_offers(db, req, offers)
        hotel = (await db.execute(select(Hotel).where(Hotel.display_name == "Sample Resort & Spa"))).scalar_one()
        assert len((hotel.specs or {}).get("gallery_photos", [])) == 3


def test_knowledge_service_skips_heavy_kb_when_db_json_supplied(monkeypatch):
    monkeypatch.setattr(HotelKnowledgeService, "_specs_cache", None)
    monkeypatch.setattr(HotelKnowledgeService, "_rep_cache", None)
    monkeypatch.setattr(HotelKnowledgeService, "_galleries_cache", {})
    monkeypatch.setattr(HotelKnowledgeService, "_images_cache", {})

    dossier = HotelKnowledgeService.get_hotel_dossier(
        hotel_name="Lazy Cache Resort",
        main_image_url="https://cdn-1.fly.pl/_/rs:fit:800:0/plain/T/lazy.webp",
        db_specs={"beach_line": 1, "gallery_photos": ["https://cdn-1.fly.pl/_/rs:fit:800:0/plain/T/lazy.webp"]},
        db_reputation={"pros": ["Чистый песчаный пляж и хороший риф"]},
    )
    assert dossier["beach_line"] == 1
    assert HotelKnowledgeService._specs_cache is None
    assert HotelKnowledgeService._rep_cache is None


@pytest.mark.asyncio
async def test_backfill_active_hotels_grouped_skips_checked_and_enriches_missing(setup_test_db, monkeypatch):
    from datetime import datetime, timezone
    from app.models.cohort import OfferCohort
    from app.services.hotel_gallery_service import HotelGalleryService

    monkeypatch.setattr(HotelKnowledgeService, "load_kb", classmethod(lambda cls, **kw: None))
    monkeypatch.setattr(HotelKnowledgeService, "_galleries_cache", {})

    captured_urls = {}

    async def fake_enrich(cls, db, url_map, **kw):
        captured_urls.update(url_map)
        return {"checked": len(url_map), "enriched": len(url_map), "photos_added": 2 * len(url_map)}

    monkeypatch.setattr(HotelGalleryService, "enrich_hotels_from_urls", classmethod(fake_enrich))

    async with setup_test_db() as db:
        dep = date.today() + timedelta(days=10)
        h_checked = Hotel(
            hotel_id="checked-hotel",
            display_name="Checked Resort",
            country="Египет",
            stars=5,
            specs={"gallery_checked_at": datetime.now(timezone.utc).isoformat()},
        )
        h_missing = Hotel(
            hotel_id="missing-hotel",
            display_name="Missing Gallery Resort",
            country="Египет",
            stars=4,
            specs={"beach_line": 1},
        )
        db.add_all([h_checked, h_missing])
        db.add_all([
            OfferCohort(
                cohort_hash="ch_1",
                filter_id="egypt_7_10",
                hotel_id="checked-hotel",
                destination_code="egypt",
                checkin_date=dep,
                duration_nights=7,
                airport_code="WAW",
                board_basis="All Inclusive",
                adults=2,
                children=1,
                offer_url="https://fly.pl/wycieczka/checked-1",
            ),
            OfferCohort(
                cohort_hash="ch_2",
                filter_id="egypt_7_10",
                hotel_id="missing-hotel",
                destination_code="egypt",
                checkin_date=dep,
                duration_nights=7,
                airport_code="WAW",
                board_basis="All Inclusive",
                adults=2,
                children=1,
                offer_url="https://fly.pl/wycieczka/missing-1",
            ),
            OfferCohort(
                cohort_hash="ch_3",
                filter_id="egypt_7_10",
                hotel_id="missing-hotel",
                destination_code="egypt",
                checkin_date=dep + timedelta(days=1),
                duration_nights=7,
                airport_code="KTW",
                board_basis="All Inclusive",
                adults=2,
                children=1,
                offer_url="https://fly.pl/wycieczka/missing-2",
            ),
        ])
        await db.commit()

        stats = await HotelGalleryService.backfill_active_hotels(db, limit=10, concurrency=2)
        assert stats["checked"] == 1
        assert list(captured_urls.keys()) == ["missing-hotel"]

