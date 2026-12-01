import uuid
from datetime import date, datetime, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.core.rate_limit import clear_rate_limit_buckets
from app.main import app
from app.models.cohort import OfferCohort
from app.models.hotel import Hotel
from app.models.price_snapshot import PriceSnapshot


@pytest.mark.asyncio
async def test_admin_endpoints_reject_unauthenticated_and_non_admin_users(setup_test_db):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        for method, path in [
            ("POST", "/api/v2/monitors/run-all-now"),
            ("POST", "/api/v2/monitors/rebuild-dashboards"),
            ("POST", "/api/v2/watchlist/trigger-check"),
        ]:
            resp = await client.request(method, path)
            assert resp.status_code == 401, f"{path} expected 401, got {resp.status_code}"

        # Register first user (admin) and second user (regular USER)
        admin_email = f"admin_{uuid.uuid4().hex[:6]}@travel.com"
        user_email = f"user_{uuid.uuid4().hex[:6]}@travel.com"
        r1 = await client.post(
            "/api/v2/auth/register",
            json={"email": admin_email, "password": "Password123!", "full_name": "Admin"},
        )
        assert r1.status_code == 201
        r2 = await client.post(
            "/api/v2/auth/register",
            json={"email": user_email, "password": "Password123!", "full_name": "Regular"},
        )
        assert r2.status_code == 201
        user_token = r2.json()["access_token"]
        user_headers = {"Authorization": f"Bearer {user_token}"}

        for method, path in [
            ("POST", "/api/v2/monitors/run-all-now"),
            ("POST", "/api/v2/monitors/rebuild-dashboards"),
            ("POST", "/api/v2/watchlist/trigger-check"),
        ]:
            resp = await client.request(method, path, headers=user_headers)
            assert resp.status_code == 403, f"{path} expected 403 for USER, got {resp.status_code}"


@pytest.mark.asyncio
async def test_admin_status_hides_admin_email_and_sets_security_headers(setup_test_db):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await client.post(
            "/api/v2/auth/register",
            json={"email": f"owner_{uuid.uuid4().hex[:6]}@travel.com", "password": "Password123!"},
        )
        resp = await client.get("/api/v2/auth/admin-status")
        assert resp.status_code == 200
        body = resp.json()
        assert body["has_admin"] is True
        assert body["admin_email"] is None
        assert resp.headers.get("x-content-type-options") == "nosniff"
        assert resp.headers.get("x-frame-options") == "SAMEORIGIN"


@pytest.mark.asyncio
async def test_registered_user_watchlist_cannot_be_accessed_by_anonymous_or_other_user(setup_test_db):
    async with setup_test_db() as session:
        session.add(Hotel(hotel_id="sec-hotel", display_name="Security Resort", country="Египет", stars=5))
        coh = OfferCohort(
            cohort_hash="sec_cohort_hash_1234",
            hotel_id="sec-hotel",
            destination_code="egypt",
            checkin_date=date(2026, 12, 20),
            duration_nights=7,
            airport_code="WAW",
        )
        session.add(coh)
        await session.flush()
        session.add(
            PriceSnapshot(
                cohort_id=coh.cohort_id,
                total_price_pln=5100.0,
                price_per_night_per_pax=364.0,
                recorded_at=datetime.now(timezone.utc),
            )
        )
        await session.commit()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r1 = await client.post(
            "/api/v2/auth/register",
            json={
                "email": f"u1_{uuid.uuid4().hex[:6]}@travel.com",
                "password": "Password123!",
                "telegram_chat_id": "tg_sec_owner_1",
            },
        )
        r2 = await client.post(
            "/api/v2/auth/register",
            json={
                "email": f"u2_{uuid.uuid4().hex[:6]}@travel.com",
                "password": "Password123!",
                "telegram_chat_id": "tg_sec_other_2",
            },
        )
        h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
        h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

        # Owner creates watchlist for their registered tg_sec_owner_1
        c_resp = await client.post(
            "/api/v2/watchlist",
            headers=h1,
            json={"cohort_hash": "sec_cohort_hash_1234", "user_chat_id": "tg_sec_owner_1", "target_price_pln": 4500.0},
        )
        assert c_resp.status_code == 200
        watch_id = c_resp.json()["watch_id"]

        # Anonymous cannot read or delete a registered user's watchlist
        assert (await client.get("/api/v2/watchlist/tg_sec_owner_1")).status_code == 401
        assert (await client.delete(f"/api/v2/watchlist/{watch_id}")).status_code == 401

        # Different user B gets 403
        assert (await client.get("/api/v2/watchlist/tg_sec_owner_1", headers=h2)).status_code == 403
        assert (await client.delete(f"/api/v2/watchlist/{watch_id}", headers=h2)).status_code == 403

        # Owner A succeeds
        assert (await client.get("/api/v2/watchlist/tg_sec_owner_1", headers=h1)).status_code == 200
        assert (await client.delete(f"/api/v2/watchlist/{watch_id}", headers=h1)).status_code == 200


@pytest.mark.asyncio
async def test_data_freshness_healthcheck_and_rate_limiter(setup_test_db, monkeypatch):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Empty DB returns 503 on /healthz/data
        r_empty = await client.get("/healthz/data")
        assert r_empty.status_code == 503

        # Seed fresh snapshot -> returns 200
        async with setup_test_db() as session:
            session.add(Hotel(hotel_id="fresh-hotel", display_name="Fresh Hotel", country="Египет", stars=5))
            coh = OfferCohort(
                cohort_hash="fresh_cohort_1234",
                hotel_id="fresh-hotel",
                destination_code="egypt",
                checkin_date=date(2026, 12, 20),
                duration_nights=7,
                airport_code="WAW",
            )
            session.add(coh)
            await session.flush()
            session.add(
                PriceSnapshot(
                    cohort_id=coh.cohort_id,
                    total_price_pln=4900.0,
                    price_per_night_per_pax=350.0,
                    recorded_at=datetime.now(timezone.utc),
                )
            )
            await session.commit()

        r_ok = await client.get("/healthz/data")
        assert r_ok.status_code == 200
        assert r_ok.json()["status"] == "ok"

        # Rate limiter enforcement test
        clear_rate_limit_buckets()
        monkeypatch.setenv("FORCE_RATE_LIMIT_TEST", "1")
        for _ in range(15):
            r_login = await client.post("/api/v2/auth/login", json={"email": "nobody@x.com", "password": "wrong"})
            assert r_login.status_code == 401
        r_blocked = await client.post("/api/v2/auth/login", json={"email": "nobody@x.com", "password": "wrong"})
        assert r_blocked.status_code == 429
        clear_rate_limit_buckets()


def test_production_secret_validation_rejects_dev_defaults():
    insecure = Settings(APP_ENV="production", _env_file=None)
    with pytest.raises(RuntimeError):
        insecure.validate_production_secrets()

    secure = Settings(
        APP_ENV="production",
        SECRET_KEY="super-strong-production-secret-key-value-2026",
        JWT_SECRET_KEY="super-strong-production-jwt-key-value-2026",
        _env_file=None,
    )
    secure.validate_production_secrets()
