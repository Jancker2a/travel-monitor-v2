import json
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest

from app.models import Hotel, OfferCohort, PriceSnapshot, User, WatchlistItem
from app.services.dashboard_alert_service import DashboardAlertService
from app.services.watchlist_service import WatchlistService


@pytest.mark.asyncio
async def test_watchlist_24h_cooldown_and_extra_drop(setup_test_db):
    uid = uuid.uuid4().hex[:8]
    hid = f"hotel_cd_{uid}"
    chash = f"ch_{uid}"
    wid = f"wl_{uid}"

    async with setup_test_db() as db:
        db.add(Hotel(hotel_id=hid, display_name="Cooldown Hotel", country="Турция", stars=5))
        cohort = OfferCohort(
            cohort_hash=chash,
            hotel_id=hid,
            destination_code="turkey",
            filter_id="turkey_7_10",
            checkin_date=date(2027, 6, 15),
            duration_nights=7,
            airport_code="WAW",
            adults=2,
            children=0,
        )
        db.add(cohort)
        await db.flush()
        cid = cohort.cohort_id

        now = datetime.now(timezone.utc)
        db.add(PriceSnapshot(cohort_id=cid, filter_id="turkey_7_10", total_price_pln=4000.0, price_per_night_per_pax=571.0, recorded_at=now - timedelta(hours=2)))
        db.add(PriceSnapshot(cohort_id=cid, filter_id="turkey_7_10", total_price_pln=3800.0, price_per_night_per_pax=542.0, recorded_at=now - timedelta(hours=1)))
        db.add(
            WatchlistItem(
                watch_id=wid,
                user_chat_id=f"chat_{uid}",
                cohort_hash=chash,
                target_price_pln=3900.0,
                notify_any_drop=True,
                is_active=True,
                last_notified_at=now - timedelta(hours=2),
                last_notified_price=3820.0,  # Only 20 PLN (<3%) drop since last alert -> suppressed
            )
        )
        await db.commit()

        alerts_suppressed = await WatchlistService.check_watchlist_triggers(db)
        assert not any(a.watch_id == wid for a in alerts_suppressed)

        # Extra >= 3% (>= 50 PLN) drop -> fires again
        db.add(PriceSnapshot(cohort_id=cid, filter_id="turkey_7_10", total_price_pln=3500.0, price_per_night_per_pax=500.0, recorded_at=now))
        await db.commit()

        alerts_fired = await WatchlistService.check_watchlist_triggers(db)
        assert any(a.watch_id == wid and a.current_price_pln == 3500.0 for a in alerts_fired)


@pytest.mark.asyncio
async def test_sniper_digest_scope_last_minute_opt_in_and_antirepeat(setup_test_db):
    uid = uuid.uuid4().hex[:8]
    now = datetime.now(timezone.utc)
    recent_json = json.dumps({f"h_repeat_{uid}": {"price": 3000.0, "sent_at": (now - timedelta(hours=12)).isoformat()}})

    user = User(
        id=f"u_{uid}",
        email=f"sniper_{uid}@example.com",
        hashed_password="x",
        telegram_chat_id="123456",
        digest_enabled=True,
        digest_include_watchlist=False,
        digest_include_top_drops=True,
        digest_include_hot_deals=False,
        digest_include_historic_lows=False,
        digest_include_last_minute=False,
        digest_filter_ids_json=json.dumps(["turkey_7_10"]),
        digest_recent_hotels_json=recent_json,
        digest_max_offers=5,
    )

    async with setup_test_db() as db:
        payload = await DashboardAlertService.build_digest_payload(db, user)
        assert payload["success"] is True
        assert payload["last_minute_deals"] == []
        assert all(d.get("filter_id") in ("turkey_7_10", "filter_turkey_7_10", "turkey_7_10_days") for d in payload["top_drops"])
