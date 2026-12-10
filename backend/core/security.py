"""Authentication (Firebase ID Token verification) and rate limiting dependencies."""

import asyncio
import logging
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from core.config import (
    FIREBASE_PROJECT_ID,
    LIVE_PREVIEW_RATE_LIMIT_PER_MINUTE,
    RATE_LIMIT_PER_MINUTE,
    REQUIRE_AUTH,
)

logger = logging.getLogger(__name__)

_bearer_scheme = HTTPBearer(auto_error=False)
_google_request_adapter = google_requests.Request()

# Sliding-window rate limit store: key -> deque of request timestamps (monotonic seconds)
_rate_limit_buckets: dict[str, deque[float]] = defaultdict(deque)
_rate_limit_lock = asyncio.Lock()
_RATE_WINDOW_SECONDS = 60.0


def _verify_token_sync(token: str) -> dict:
    claims = google_id_token.verify_firebase_token(
        token,
        _google_request_adapter,
        audience=FIREBASE_PROJECT_ID or None,
    )
    if FIREBASE_PROJECT_ID:
        expected_iss = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
        if claims.get("iss") != expected_iss:
            raise ValueError("Invalid Firebase token issuer.")
    return claims


async def verify_firebase_auth(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> Optional[dict]:
    """Verify Firebase Bearer token when authentication is enabled or token is supplied."""
    if not credentials or not credentials.credentials:
        if REQUIRE_AUTH:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required. Provide a valid Bearer token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return None

    if not FIREBASE_PROJECT_ID:
        if REQUIRE_AUTH:
            logger.error("REQUIRE_AUTH is enabled but FIREBASE_PROJECT_ID is not configured.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service is not configured.",
            )
        return None

    try:
        claims = await asyncio.to_thread(_verify_token_sync, credentials.credentials)
        return claims
    except Exception as exc:
        logger.warning("Firebase ID token verification failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def _get_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


async def enforce_rate_limit(
    request: Request,
    user_claims: Optional[dict] = Depends(verify_firebase_auth),
) -> Optional[dict]:
    """Enforce separate sliding-window limits for full analysis vs lightweight live preview frames."""
    is_live_preview = request.query_params.get("skip_llm", "").strip().lower() in ("true", "1", "yes")
    limit_per_min = LIVE_PREVIEW_RATE_LIMIT_PER_MINUTE if is_live_preview else RATE_LIMIT_PER_MINUTE
    if limit_per_min <= 0:
        return user_claims

    uid = user_claims.get("user_id") or user_claims.get("sub") if user_claims else None
    identity = f"uid:{uid}" if uid else f"ip:{_get_client_ip(request)}"
    bucket_key = f"{'live' if is_live_preview else 'full'}:{identity}"
    now = time.monotonic()

    async with _rate_limit_lock:
        bucket = _rate_limit_buckets[bucket_key]
        cutoff = now - _RATE_WINDOW_SECONDS
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if len(bucket) >= limit_per_min:
            retry_after = max(1, int(_RATE_WINDOW_SECONDS - (now - bucket[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait before scanning again.",
                headers={"Retry-After": str(retry_after)},
            )

        bucket.append(now)

    return user_claims
