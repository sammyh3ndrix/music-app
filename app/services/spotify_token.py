from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional
import os
import httpx

from app.models import User


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_dt(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def refresh_user_spotify_token(user: User, db) -> bool:
    """Refresh user's Spotify access token using stored refresh token."""
    if not getattr(user, "spotify_refresh_token", None):
        return False

    client_id = os.getenv("SPOTIFY_CLIENT_ID", "")
    client_secret = os.getenv("SPOTIFY_CLIENT_SECRET", "")
    if not client_id or not client_secret:
        return False

    try:
        resp = httpx.post(
            "https://accounts.spotify.com/api/token",
            data={
                "grant_type": "refresh_token",
                "refresh_token": user.spotify_refresh_token,
                "client_id": client_id,
                "client_secret": client_secret,
            },
            timeout=12,
        )
        if resp.status_code != 200:
            return False

        data = resp.json()
        new_access = data.get("access_token")
        if not new_access:
            return False

        user.spotify_access_token = new_access
        if data.get("refresh_token"):
            user.spotify_refresh_token = data["refresh_token"]
        expires_in = int(data.get("expires_in", 3600))
        user.spotify_expires_at = _utc_now() + timedelta(seconds=expires_in)
        db.commit()
        return True
    except Exception:
        db.rollback()
        return False


def get_user_spotify_headers(user: User, db, probe_if_needed: bool = True) -> Optional[dict]:
    """
    Return valid Spotify auth headers for a user.
    Refreshes token when expiry is near/expired, and optionally probes /me when expiry metadata is missing.
    """
    token = getattr(user, "spotify_access_token", None)
    if not token:
        return None

    exp = _normalize_dt(getattr(user, "spotify_expires_at", None))
    if exp and (exp - _utc_now()).total_seconds() < 180:
        if not refresh_user_spotify_token(user, db):
            return None
        token = getattr(user, "spotify_access_token", None)
        if not token:
            return None

    if probe_if_needed and not exp:
        try:
            test = httpx.get("https://api.spotify.com/v1/me", headers={"Authorization": f"Bearer {token}"}, timeout=6)
            if test.status_code == 401:
                if not refresh_user_spotify_token(user, db):
                    return None
                token = getattr(user, "spotify_access_token", None)
                if not token:
                    return None
        except Exception:
            # avoid hard-failing discovery flows on network jitter
            pass

    return {"Authorization": f"Bearer {token}"}
