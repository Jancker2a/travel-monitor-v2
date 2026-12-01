from datetime import datetime, timezone
import pytest
from app.services.github_dispatch_service import (
    compute_next_dispatch_utc,
    GitHubDispatchService,
)


def test_compute_next_dispatch_utc_2h_slots():
    # 14:10 -> 14:17
    t1 = datetime(2026, 12, 1, 14, 10, tzinfo=timezone.utc)
    assert compute_next_dispatch_utc(t1, interval_hours=2, minute=17) == datetime(2026, 12, 1, 14, 17, tzinfo=timezone.utc)

    # 14:20 -> 16:17
    t2 = datetime(2026, 12, 1, 14, 20, tzinfo=timezone.utc)
    assert compute_next_dispatch_utc(t2, interval_hours=2, minute=17) == datetime(2026, 12, 1, 16, 17, tzinfo=timezone.utc)

    # 15:05 -> 16:17
    t3 = datetime(2026, 12, 1, 15, 5, tzinfo=timezone.utc)
    assert compute_next_dispatch_utc(t3, interval_hours=2, minute=17) == datetime(2026, 12, 1, 16, 17, tzinfo=timezone.utc)

    # 22:30 -> next day 00:17
    t4 = datetime(2026, 12, 1, 22, 30, tzinfo=timezone.utc)
    assert compute_next_dispatch_utc(t4, interval_hours=2, minute=17) == datetime(2026, 12, 2, 0, 17, tzinfo=timezone.utc)


@pytest.mark.asyncio
async def test_trigger_monitoring_workflow_no_token(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "GH_DISPATCH_TOKEN", None)
    res = await GitHubDispatchService.trigger_monitoring_workflow()
    assert res["triggered"] is False


@pytest.mark.asyncio
async def test_trigger_monitoring_workflow_success(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "GH_DISPATCH_TOKEN", "ghp_test_token")

    calls = []

    class _FakeResp:
        status_code = 204
        text = ""

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def post(self, url, headers=None, json=None):
            calls.append((url, headers, json))
            return _FakeResp()

    monkeypatch.setattr("app.services.github_dispatch_service.httpx.AsyncClient", _FakeClient)
    res = await GitHubDispatchService.trigger_monitoring_workflow(reason="unit_test")
    assert res["triggered"] is True
    assert res["status_code"] == 204
    assert len(calls) == 1
    assert calls[0][0].endswith("/actions/workflows/monitoring.yml/dispatches")
    assert calls[0][2] == {"ref": "main"}


@pytest.mark.asyncio
async def test_fetch_page_html_falls_back_to_playwright_on_403(monkeypatch):
    from app.services.live_scraper import LiveScraperService

    class _Fake403Resp:
        status_code = 403
        text = "<html><title>403 Forbidden</title></html>"

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def get(self, url):
            return _Fake403Resp()

    pw_calls = []

    async def _fake_pw(cls, url, timeout_seconds=25.0):
        pw_calls.append(url)
        return "<html><div class='card-offer-search'>ok</div></html>"

    monkeypatch.setattr("app.services.live_scraper.httpx.AsyncClient", _FakeClient)
    monkeypatch.setattr(LiveScraperService, "_fetch_page_html_via_playwright", classmethod(_fake_pw))

    html = await LiveScraperService.fetch_page_html("https://fly.pl/szukaj-wycieczek/?test=1")
    assert pw_calls == ["https://fly.pl/szukaj-wycieczek/?test=1"]
    assert "card-offer-search" in html
