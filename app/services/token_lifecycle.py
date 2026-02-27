from datetime import datetime, timedelta, timezone
import httpx
from app.models import User


def refresh_spotify(user: User, client_id: str, client_secret: str) -> bool:
    if not user.spotify_refresh_token:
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
        user.spotify_access_token = data.get("access_token")
        if data.get("refresh_token"):
            user.spotify_refresh_token = data["refresh_token"]
        expires_in = int(data.get("expires_in", 3600))
        user.spotify_expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)
        return True
    except Exception:
        return False


def spotify_health(user: User) -> tuple[bool, int | None]:
    if not user.spotify_access_token:
        return False, None
    try:
        r = httpx.get("https://api.spotify.com/v1/me", headers={"Authorization": f"Bearer {user.spotify_access_token}"}, timeout=8)
        return r.status_code == 200, r.status_code
    except Exception:
        return False, None


def soundcloud_health(token: str | None) -> tuple[bool, int | None]:
    if not token:
        return False, None
    try:
        r = httpx.get("https://api.soundcloud.com/me", headers={"Authorization": f"Bearer {token}"}, timeout=8)
        return r.status_code == 200, r.status_code
    except Exception:
        return False, None
