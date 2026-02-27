from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
from fastapi.responses import RedirectResponse
import os

router = APIRouter(prefix="/integrations", tags=["integrations"])

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "http://localhost:8000/spotify/callback")
AUDIOMACK_CONSUMER_KEY = os.getenv("AUDIOMACK_CONSUMER_KEY", "")
AUDIOMACK_CALLBACK_URI = os.getenv("AUDIOMACK_CALLBACK_URI", "http://localhost:8000/integrations/audiomack/callback")


def _connected_apps(user: User) -> dict:
    return user.connected_apps if isinstance(user.connected_apps, dict) else {}


@router.get("/status")
def integrations_status(user: User = Depends(get_current_user)):
    apps = _connected_apps(user)
    return {
        "spotify": {
            "connected": bool(user.spotify_linked and user.spotify_access_token),
            "last_sync_at": apps.get("spotify", {}).get("last_sync_at"),
        },
        "audiomack": {
            "connected": bool(apps.get("audiomack", {}).get("connected", False)),
            "last_sync_at": apps.get("audiomack", {}).get("last_sync_at"),
            "configured": bool(AUDIOMACK_CONSUMER_KEY and os.getenv("AUDIOMACK_CONSUMER_SECRET", "")),
        },
        "deezer": {
            "connected": bool(apps.get("deezer", {}).get("connected", False)),
            "last_sync_at": apps.get("deezer", {}).get("last_sync_at"),
        },
    }


@router.get("/{provider}/connect")
def integration_connect(provider: str, user: User = Depends(get_current_user)):
    provider = provider.lower()

    if provider == "spotify":
        if not SPOTIFY_CLIENT_ID:
            raise HTTPException(status_code=500, detail="Spotify not configured")
        scopes = "user-read-private user-read-email user-top-read user-read-recently-played playlist-modify-public playlist-modify-private"
        auth_url = (
            f"https://accounts.spotify.com/authorize?"
            f"client_id={SPOTIFY_CLIENT_ID}&response_type=code&redirect_uri={SPOTIFY_REDIRECT_URI}"
            f"&scope={scopes}&state={user.id}"
        )
        return {"provider": provider, "auth_url": auth_url}

    if provider == "audiomack":
        if not AUDIOMACK_CONSUMER_KEY:
            raise HTTPException(status_code=500, detail="Audiomack not configured")
        # Step 1 for OAuth 1.0a is request_token server-side; expose placeholder connect URL for now
        return {
            "provider": provider,
            "auth_url": f"{AUDIOMACK_CALLBACK_URI}?status=needs_server_side_request_token",
            "note": "Audiomack requires OAuth 1.0a request_token/access_token flow server-side.",
        }

    raise HTTPException(status_code=404, detail="Unsupported provider")


@router.post("/{provider}/sync")
def integration_sync(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = provider.lower()
    apps = _connected_apps(user)

    apps.setdefault(provider, {})
    apps[provider]["last_sync_at"] = __import__("datetime").datetime.utcnow().isoformat() + "Z"

    if provider == "spotify":
        apps[provider]["connected"] = bool(user.spotify_linked and user.spotify_access_token)
    else:
        apps[provider]["connected"] = bool(apps[provider].get("connected", False))

    user.connected_apps = apps
    db.commit()

    return {"provider": provider, "status": "sync_recorded", "connected": apps[provider]["connected"], "last_sync_at": apps[provider]["last_sync_at"]}


@router.get("/audiomack/callback")
def audiomack_callback(status: str | None = None):
    return RedirectResponse(url=f"http://localhost:3000/sync?provider=audiomack&status={status or 'callback_received'}")
