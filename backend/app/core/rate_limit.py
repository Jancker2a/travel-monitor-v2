"""Lightweight in-memory sliding-window rate limiter for FastAPI endpoints."""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from fastapi import HTTPException, Request, status

_BUCKETS: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
_MAX_TRACKED_KEYS = 4096


def _extract_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        first_ip = xff.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def clear_rate_limit_buckets() -> None:
    """Clears all rate-limit tracking state (used by unit tests)."""
    _BUCKETS.clear()


def rate_limit(max_requests: int, window_seconds: int, scope: str = "default"):
    """FastAPI dependency enforcing an IP-scoped sliding-window request limit."""

    async def _dependency(request: Request) -> None:
        if os.environ.get("PYTEST_CURRENT_TEST") and os.environ.get("FORCE_RATE_LIMIT_TEST") != "1":
            return

        now = time.monotonic()
        ip = _extract_client_ip(request)
        key = (scope, ip)

        if len(_BUCKETS) >= _MAX_TRACKED_KEYS and key not in _BUCKETS:
            cutoff = now - window_seconds
            stale_keys = [k for k, dq in _BUCKETS.items() if not dq or dq[-1] < cutoff]
            for sk in stale_keys:
                _BUCKETS.pop(sk, None)
            if len(_BUCKETS) >= _MAX_TRACKED_KEYS:
                _BUCKETS.clear()

        dq = _BUCKETS[key]
        cutoff = now - window_seconds
        while dq and dq[0] < cutoff:
            dq.popleft()

        if len(dq) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Слишком много запросов. Повторите попытку позже.",
                headers={"Retry-After": str(window_seconds)},
            )
        dq.append(now)

    return _dependency
