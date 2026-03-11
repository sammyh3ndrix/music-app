from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from fastapi.responses import RedirectResponse
from datetime import datetime, timedelta, timezone
from requests_oauthlib import OAuth1Session
import os
import secrets
import hashlib
import base64
import httpx
import time

from app.database import get_db
from app.models import User
from app.auth import get_current_user

router = APIRouter(prefix="/integrations", tags=["integrations"])

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "http://localhost:8000/spotify/callback")

AUDIOMACK_BASE = "https://api.audiomack.com/v1"
AUDIOMACK_AUTH_URL = "https://audiomack.com/oauth/authenticate"
AUDIOMACK_REQUEST_TOKEN_URL = f"{AUDIOMACK_BASE}/request_token"
AUDIOMACK_ACCESS_TOKEN_URL = f"{AUDIOMACK_BASE}/access_token"
AUDIOMACK_CONSUMER_KEY = os.getenv("AUDIOMACK_CONSUMER_KEY", "")
AUDIOMACK_CONSUMER_SECRET = os.getenv("AUDIOMACK_CONSUMER_SECRET", "")
AUDIOMACK_CALLBACK_URI = os.getenv("AUDIOMACK_CALLBACK_URI", "http://localhost:8000/integrations/audiomack/callback")

SOUNDCLOUD_CLIENT_ID = os.getenv("SOUNDCLOUD_CLIENT_ID", "")
SOUNDCLOUD_CLIENT_SECRET = os.getenv("SOUNDCLOUD_CLIENT_SECRET", "")
SOUNDCLOUD_REDIRECT_URI = os.getenv("SOUNDCLOUD_REDIRECT_URI", "http://localhost:8000/integrations/soundcloud/callback")
# Guard against stale/dead tunnel URLs in inherited env vars
if "ngrok-free.dev" in SOUNDCLOUD_REDIRECT_URI:
    SOUNDCLOUD_REDIRECT_URI = "http://127.0.0.1:8000/integrations/soundcloud/callback"
SOUNDCLOUD_AUTH_URL = "https://secure.soundcloud.com/authorize"
SOUNDCLOUD_TOKEN_URL = "https://secure.soundcloud.com/oauth/token"
SOUNDCLOUD_ME_URL = "https://api.soundcloud.com/me"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")
YOUTUBE_REDIRECT_URI = os.getenv("YOUTUBE_REDIRECT_URI", "http://localhost:8000/integrations/youtube/callback")

FRONTEND_SYNC_URL = os.getenv("FRONTEND_SYNC_URL", "http://localhost:3000/sync")

APPLE_MUSIC_TEAM_ID = os.getenv("APPLE_MUSIC_TEAM_ID", "")
APPLE_MUSIC_KEY_ID = os.getenv("APPLE_MUSIC_KEY_ID", "")
APPLE_MUSIC_PRIVATE_KEY_PATH = os.getenv("APPLE_MUSIC_PRIVATE_KEY_PATH", "")
APPLE_MUSIC_PRIVATE_KEY = os.getenv("APPLE_MUSIC_PRIVATE_KEY", "")


def _apple_dev_token() -> str:
    if not APPLE_MUSIC_TEAM_ID or not APPLE_MUSIC_KEY_ID:
        raise HTTPException(status_code=400, detail="Apple Music not configured")

    key_text = APPLE_MUSIC_PRIVATE_KEY
    if not key_text and APPLE_MUSIC_PRIVATE_KEY_PATH:
        try:
            with open(APPLE_MUSIC_PRIVATE_KEY_PATH, "r", encoding="utf-8") as f:
                key_text = f.read()
        except Exception:
            raise HTTPException(status_code=400, detail="Apple Music private key file not readable")
    if not key_text:
        raise HTTPException(status_code=400, detail="Apple Music private key missing")

    try:
        import jwt
        now = int(time.time())
        token = jwt.encode(
            {"iss": APPLE_MUSIC_TEAM_ID, "iat": now, "exp": now + 60 * 60 * 24 * 30},
            key_text,
            algorithm="ES256",
            headers={"alg": "ES256", "kid": APPLE_MUSIC_KEY_ID},
        )
        return token if isinstance(token, str) else token.decode("utf-8")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Apple dev token sign failed: {e}")


def _connected_apps(user: User) -> dict:
    # Return a COPY so SQLAlchemy detects reassignment on JSON columns
    return dict(user.connected_apps) if isinstance(user.connected_apps, dict) else {}


def _audiomack_configured() -> bool:
    return bool(AUDIOMACK_CONSUMER_KEY and AUDIOMACK_CONSUMER_SECRET)


def _soundcloud_configured() -> bool:
    return bool(SOUNDCLOUD_CLIENT_ID and SOUNDCLOUD_CLIENT_SECRET)


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)[:96]
    digest = hashlib.sha256(verifier.encode("utf-8")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("utf-8").rstrip("=")
    return verifier, challenge


@router.get("/status")
def integrations_status(user: User = Depends(get_current_user)):
    apps = _connected_apps(user)

    def _app(name: str) -> dict:
        v = apps.get(name)
        return v if isinstance(v, dict) else {}

    sp = _app("spotify")
    am = _app("apple_music")
    ak = _app("audiomack")
    sc = _app("soundcloud")
    dz = _app("deezer")

    return {
        "spotify": {
            "connected": bool(user.spotify_linked and user.spotify_access_token),
            "last_sync_at": sp.get("last_sync_at"),
        },
        "apple_music": {
            "connected": bool(am.get("connected", False) or apps.get("apple_music") is True),
            "has_user_token": bool(am.get("user_token")),
            "last_sync_at": am.get("last_sync_at"),
            "configured": bool(APPLE_MUSIC_TEAM_ID and APPLE_MUSIC_KEY_ID),
        },
        "audiomack": {
            "connected": bool(ak.get("connected", False)),
            "last_sync_at": ak.get("last_sync_at"),
            "configured": _audiomack_configured(),
        },
        "soundcloud": {
            "connected": bool(sc.get("connected", False)),
            "last_sync_at": sc.get("last_sync_at"),
            "configured": _soundcloud_configured(),
        },
        "deezer": {
            "connected": bool(dz.get("connected", False)),
            "last_sync_at": dz.get("last_sync_at"),
        },
        "youtube": {
            "connected": bool(user.youtube_access_token),
            "last_sync_at": _app("youtube").get("last_sync_at"),
        },
    }


@router.get("/apple-music/library/playlists")
async def apple_music_library_playlists(user: User = Depends(get_current_user)):
    """Fetch the user's Apple Music library playlists."""
    apps = _connected_apps(user)
    am = apps.get("apple_music") if isinstance(apps.get("apple_music"), dict) else {}
    user_token = am.get("user_token", "")
    if not user_token:
        raise HTTPException(status_code=400, detail="Apple Music not connected or missing user token")

    dev_token = _apple_dev_token()
    headers = {"Authorization": f"Bearer {dev_token}", "Music-User-Token": user_token}

    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get("https://api.music.apple.com/v1/me/library/playlists", headers=headers)

    if r.status_code != 200:
        raise HTTPException(status_code=r.status_code, detail=f"Apple Music API error ({r.status_code})")

    items = r.json().get("data", [])
    playlists = []
    for item in items:
        attrs = item.get("attributes", {})
        artwork = attrs.get("artwork", {})
        artwork_url = ""
        if artwork and artwork.get("url"):
            artwork_url = artwork["url"].replace("{w}", "300").replace("{h}", "300")
        playlists.append({
            "id": item.get("id", ""),
            "name": attrs.get("name", ""),
            "track_count": attrs.get("trackCount", 0),
            "artwork_url": artwork_url,
            "description": (attrs.get("description", {}) or {}).get("standard", ""),
        })

    return {"playlists": playlists}


@router.get("/apple-music/dev-token")
def apple_music_dev_token(user: User = Depends(get_current_user)):
    token = _apple_dev_token()
    return {"developer_token": token, "expires_in_days": 30, "key_id": APPLE_MUSIC_KEY_ID, "team_id": APPLE_MUSIC_TEAM_ID}


@router.post("/apple-music/user-token")
def apple_music_user_token(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    token = (payload.get("user_token") or "").strip()
    if not token:
        raise HTTPException(status_code=422, detail="user_token is required")

    # Probe token quickly
    dev = _apple_dev_token()
    r = httpx.get("https://api.music.apple.com/v1/me/recent/played/tracks", headers={"Authorization": f"Bearer {dev}", "Music-User-Token": token}, timeout=10)
    if r.status_code not in (200, 204):
        raise HTTPException(status_code=400, detail=f"Invalid Apple Music user token ({r.status_code})")

    apps = _connected_apps(user)
    apps["apple_music"] = {
        "connected": True,
        "user_token": token,
        "connected_at": datetime.now(timezone.utc).isoformat(),
        "last_sync_at": datetime.now(timezone.utc).isoformat(),
    }
    user.connected_apps = apps
    db.commit()
    return {"status": "connected", "provider": "apple_music"}


@router.get("/{provider}/connect")
def integration_connect(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = provider.lower()

    if provider == "spotify":
        if not SPOTIFY_CLIENT_ID:
            raise HTTPException(status_code=500, detail="Spotify not configured")
        scopes = "user-read-private user-read-email user-top-read user-read-recently-played user-library-read playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private"
        auth_url = (
            f"https://accounts.spotify.com/authorize?"
            f"client_id={SPOTIFY_CLIENT_ID}&response_type=code&redirect_uri={SPOTIFY_REDIRECT_URI}"
            f"&scope={scopes}&state={user.id}"
        )
        return {"provider": provider, "auth_url": auth_url}

    if provider == "audiomack":
        if not _audiomack_configured():
            raise HTTPException(status_code=500, detail="Audiomack not configured")

        try:
            oauth = OAuth1Session(
                AUDIOMACK_CONSUMER_KEY,
                client_secret=AUDIOMACK_CONSUMER_SECRET,
                callback_uri=AUDIOMACK_CALLBACK_URI,
            )
            token_data = oauth.fetch_request_token(AUDIOMACK_REQUEST_TOKEN_URL)
            request_token = token_data.get("oauth_token")
            request_secret = token_data.get("oauth_token_secret")
            if not request_token or not request_secret:
                raise HTTPException(status_code=502, detail="Audiomack request token missing in response")

            apps = _connected_apps(user)
            apps["audiomack_pending"] = {
                "request_token": request_token,
                "request_secret": request_secret,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            user.connected_apps = apps
            db.commit()

            auth_url = oauth.authorization_url(AUDIOMACK_AUTH_URL)
            return {"provider": provider, "auth_url": auth_url}
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Audiomack OAuth start failed: {str(e)}")

    if provider == "soundcloud":
        if not _soundcloud_configured():
            raise HTTPException(status_code=500, detail="SoundCloud not configured")

        state = str(user.id)
        code_verifier, code_challenge = _pkce_pair()

        apps = _connected_apps(user)
        apps["soundcloud_pending"] = {
            "state": state,
            "code_verifier": code_verifier,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        user.connected_apps = apps
        db.commit()

        auth_url = (
            f"{SOUNDCLOUD_AUTH_URL}?"
            f"client_id={SOUNDCLOUD_CLIENT_ID}"
            f"&redirect_uri={SOUNDCLOUD_REDIRECT_URI}"
            f"&response_type=code"
            f"&code_challenge={code_challenge}"
            f"&code_challenge_method=S256"
            f"&state={state}"
        )
        return {"provider": provider, "auth_url": auth_url}

    if provider == "youtube":
        if not GOOGLE_CLIENT_ID:
            raise HTTPException(status_code=500, detail="Google OAuth not configured")
        scopes = "https://www.googleapis.com/auth/youtube"
        auth_url = (
            f"https://accounts.google.com/o/oauth2/v2/auth?"
            f"client_id={GOOGLE_CLIENT_ID}&response_type=code&redirect_uri={YOUTUBE_REDIRECT_URI}"
            f"&scope={scopes}&access_type=offline&prompt=consent&state={user.id}"
        )
        return {"provider": provider, "auth_url": auth_url}

    raise HTTPException(status_code=404, detail="Unsupported provider")


@router.post("/{provider}/sync")
def integration_sync(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = provider.lower()
    apps = _connected_apps(user)

    apps.setdefault(provider, {})
    apps[provider]["last_sync_at"] = datetime.now(timezone.utc).isoformat()

    if provider == "spotify":
        apps[provider]["connected"] = bool(user.spotify_linked and user.spotify_access_token)

    elif provider == "audiomack":
        auth = apps.get("audiomack", {})
        token = auth.get("oauth_token")
        secret = auth.get("oauth_token_secret")
        connected = bool(auth.get("connected") and token and secret)
        if connected:
            try:
                oauth = OAuth1Session(
                    AUDIOMACK_CONSUMER_KEY,
                    client_secret=AUDIOMACK_CONSUMER_SECRET,
                    resource_owner_key=token,
                    resource_owner_secret=secret,
                )
                resp = oauth.get(f"{AUDIOMACK_BASE}/music/trending", timeout=10)
                connected = resp.status_code in (200, 401, 403)
                apps[provider]["last_probe_status"] = resp.status_code
            except Exception:
                connected = False
        apps[provider]["connected"] = connected

    elif provider == "soundcloud":
        auth = apps.get("soundcloud", {})
        token = auth.get("access_token")
        connected = bool(auth.get("connected") and token)
        if connected:
            try:
                r = httpx.get(SOUNDCLOUD_ME_URL, headers={"Authorization": f"Bearer {token}"}, timeout=10)
                connected = r.status_code == 200
                apps[provider]["last_probe_status"] = r.status_code
            except Exception:
                connected = False
        apps[provider]["connected"] = connected

    else:
        apps[provider]["connected"] = bool(apps[provider].get("connected", False))

    user.connected_apps = apps
    db.commit()

    return {
        "provider": provider,
        "status": "sync_recorded",
        "connected": apps[provider]["connected"],
        "last_sync_at": apps[provider]["last_sync_at"],
    }


@router.delete("/{provider}/disconnect")
def integration_disconnect(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = provider.lower()
    apps = _connected_apps(user)

    if provider == "spotify":
        user.spotify_access_token = None
        user.spotify_refresh_token = None
        user.spotify_linked = False
        user.spotify_expires_at = None
        apps.pop("spotify", None)
    elif provider in apps:
        apps.pop(provider, None)
    else:
        raise HTTPException(status_code=404, detail=f"No connection found for {provider}")

    # Also clean up any pending OAuth state
    apps.pop(f"{provider}_pending", None)
    user.connected_apps = apps
    db.commit()

    return {"status": "disconnected", "provider": provider}


@router.get("/audiomack/callback")
def audiomack_callback(oauth_token: str | None = None, oauth_verifier: str | None = None, db: Session = Depends(get_db)):
    if not oauth_token or not oauth_verifier:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=audiomack&status=missing_callback_params")

    users = db.query(User).all()
    matched_user = None
    pending_secret = None

    for u in users:
        apps = _connected_apps(u)
        pending = apps.get("audiomack_pending", {})
        if pending.get("request_token") == oauth_token:
            matched_user = u
            pending_secret = pending.get("request_secret")
            break

    if not matched_user or not pending_secret:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=audiomack&status=pending_token_not_found")

    try:
        oauth = OAuth1Session(
            AUDIOMACK_CONSUMER_KEY,
            client_secret=AUDIOMACK_CONSUMER_SECRET,
            resource_owner_key=oauth_token,
            resource_owner_secret=pending_secret,
            verifier=oauth_verifier,
        )
        access_data = oauth.fetch_access_token(AUDIOMACK_ACCESS_TOKEN_URL)

        access_token = access_data.get("oauth_token")
        access_secret = access_data.get("oauth_token_secret")
        if not access_token or not access_secret:
            return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=audiomack&status=access_token_missing")

        apps = _connected_apps(matched_user)
        apps.pop("audiomack_pending", None)
        apps["audiomack"] = {
            "connected": True,
            "oauth_token": access_token,
            "oauth_token_secret": access_secret,
            "connected_at": datetime.now(timezone.utc).isoformat(),
            "last_sync_at": datetime.now(timezone.utc).isoformat(),
        }
        matched_user.connected_apps = apps
        db.commit()

        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=audiomack&status=connected")
    except Exception:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=audiomack&status=access_exchange_failed")


@router.get("/soundcloud/callback")
def soundcloud_callback(code: str | None = None, state: str | None = None, db: Session = Depends(get_db)):
    if not code or not state:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=missing_code_or_state")

    user = db.query(User).filter(User.id == int(state)).first()
    if not user:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=user_not_found")

    apps = _connected_apps(user)
    pending = apps.get("soundcloud_pending", {})
    code_verifier = pending.get("code_verifier")
    if not code_verifier or pending.get("state") != state:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=pkce_state_mismatch")

    try:
        resp = httpx.post(
            SOUNDCLOUD_TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "client_id": SOUNDCLOUD_CLIENT_ID,
                "client_secret": SOUNDCLOUD_CLIENT_SECRET,
                "redirect_uri": SOUNDCLOUD_REDIRECT_URI,
                "code": code,
                "code_verifier": code_verifier,
            },
            headers={"accept": "application/json; charset=utf-8", "Content-Type": "application/x-www-form-urlencoded"},
            timeout=20,
        )
        if resp.status_code != 200:
            return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=token_exchange_failed_{resp.status_code}")

        token_data = resp.json()
        access_token = token_data.get("access_token")
        if not access_token:
            return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=access_token_missing")

        apps.pop("soundcloud_pending", None)
        expires_in = int(token_data.get("expires_in", 3600))
        apps["soundcloud"] = {
            "connected": True,
            "access_token": access_token,
            "refresh_token": token_data.get("refresh_token"),
            "scope": token_data.get("scope"),
            "expires_at": (datetime.now(timezone.utc).timestamp() + expires_in),
            "connected_at": datetime.now(timezone.utc).isoformat(),
            "last_sync_at": datetime.now(timezone.utc).isoformat(),
        }
        user.connected_apps = apps
        db.commit()

        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=connected")
    except Exception:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=soundcloud&status=callback_error")


@router.get("/youtube/callback")
def youtube_callback(code: str | None = None, state: str | None = None, db: Session = Depends(get_db)):
    if not code or not state:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=missing_code_or_state")

    user = db.query(User).filter(User.id == int(state)).first()
    if not user:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=user_not_found")

    try:
        resp = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "authorization_code",
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "redirect_uri": YOUTUBE_REDIRECT_URI,
                "code": code,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=20,
        )
        if resp.status_code != 200:
            return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=token_exchange_failed_{resp.status_code}")

        token_data = resp.json()
        access_token = token_data.get("access_token")
        if not access_token:
            return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=access_token_missing")

        expires_in = int(token_data.get("expires_in", 3600))
        user.youtube_access_token = access_token
        user.youtube_refresh_token = token_data.get("refresh_token")
        user.youtube_expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)

        apps = _connected_apps(user)
        apps["youtube"] = {
            "connected": True,
            "connected_at": datetime.now(timezone.utc).isoformat(),
            "last_sync_at": datetime.now(timezone.utc).isoformat(),
        }
        user.connected_apps = apps
        db.commit()

        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=connected")
    except Exception:
        return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=youtube&status=callback_error")

