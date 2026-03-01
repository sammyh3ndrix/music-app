from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth import get_current_user
from app.models import User
from app.services.token_lifecycle import spotify_health, soundcloud_health, refresh_spotify
import os
import httpx
SOUNDCLOUD_TOKEN_URL = "https://secure.soundcloud.com/oauth/token"

router = APIRouter(prefix="/integration-health", tags=["integrations-health"])


@router.get("/health")
def integration_health(user: User = Depends(get_current_user)):
    sp_ok, sp_code = spotify_health(user)
    apps = user.connected_apps if isinstance(user.connected_apps, dict) else {}
    sc_token = (apps.get("soundcloud") or {}).get("access_token")
    sc_ok, sc_code = soundcloud_health(sc_token)
    return {
        "spotify": {"ok": sp_ok, "status_code": sp_code},
        "soundcloud": {"ok": sc_ok, "status_code": sc_code},
    }


@router.post("/tokens/refresh")
def refresh_tokens(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    refreshed = {}
    if user.spotify_linked:
        ok = refresh_spotify(user, os.getenv("SPOTIFY_CLIENT_ID", ""), os.getenv("SPOTIFY_CLIENT_SECRET", ""))
        refreshed["spotify"] = ok

    apps = user.connected_apps if isinstance(user.connected_apps, dict) else {}
    sc = apps.get("soundcloud") or {}
    if sc.get("refresh_token"):
        try:
            r = httpx.post(SOUNDCLOUD_TOKEN_URL, data={
                "grant_type": "refresh_token",
                "client_id": os.getenv("SOUNDCLOUD_CLIENT_ID", ""),
                "client_secret": os.getenv("SOUNDCLOUD_CLIENT_SECRET", ""),
                "refresh_token": sc.get("refresh_token"),
            }, timeout=15)
            if r.status_code == 200:
                t = r.json()
                sc["access_token"] = t.get("access_token")
                if t.get("refresh_token"):
                    sc["refresh_token"] = t.get("refresh_token")
                if t.get("expires_in"):
                    from datetime import datetime, timezone
                    sc["expires_at"] = datetime.now(timezone.utc).timestamp() + int(t.get("expires_in"))
                apps["soundcloud"] = sc
                user.connected_apps = apps
                refreshed["soundcloud"] = True
            else:
                refreshed["soundcloud"] = False
        except Exception:
            refreshed["soundcloud"] = False

    db.commit()
    return {"refreshed": refreshed}
