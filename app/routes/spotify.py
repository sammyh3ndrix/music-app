from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.database import get_db
from app.models import User, Track
from app.auth import get_current_user
from app.schemas import TrackResponse
import os
FRONTEND_SYNC_URL = os.getenv("FRONTEND_SYNC_URL", "http://localhost:3000/sync")
import httpx

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "")
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "http://localhost:8000/spotify/callback")

router = APIRouter(prefix="/spotify", tags=["spotify"])


@router.get("/reauth/{user_id}")
def spotify_reauth(user_id: int):
    """Browser-friendly Spotify re-auth (no JWT needed)."""
    if not SPOTIFY_CLIENT_ID:
        raise HTTPException(status_code=500, detail="Spotify not configured")
    scopes = "user-read-private user-read-email user-top-read user-read-recently-played playlist-modify-public playlist-modify-private"
    auth_url = (
        f"https://accounts.spotify.com/authorize?"
        f"client_id={SPOTIFY_CLIENT_ID}&response_type=code&redirect_uri={SPOTIFY_REDIRECT_URI}"
        f"&scope={scopes}&state={user_id}"
    )
    return RedirectResponse(auth_url)


@router.get("/connect")
def spotify_connect(user: User = Depends(get_current_user)):
    """Initiate Spotify OAuth flow."""
    if not SPOTIFY_CLIENT_ID:
        raise HTTPException(status_code=500, detail="Spotify not configured. Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env")

    scopes = "user-read-private user-read-email user-top-read user-read-recently-played playlist-modify-public playlist-modify-private"
    auth_url = (
        f"https://accounts.spotify.com/authorize?"
        f"client_id={SPOTIFY_CLIENT_ID}&response_type=code&redirect_uri={SPOTIFY_REDIRECT_URI}"
        f"&scope={scopes}&state={user.id}"
    )
    return {"auth_url": auth_url}


@router.get("/callback")
def spotify_callback(code: str, state: str, db: Session = Depends(get_db)):
    """Handle Spotify OAuth callback."""
    user_id = int(state)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Exchange code for tokens
    token_resp = httpx.post(
        "https://accounts.spotify.com/api/token",
        data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": SPOTIFY_REDIRECT_URI,
            "client_id": SPOTIFY_CLIENT_ID,
            "client_secret": SPOTIFY_CLIENT_SECRET,
        },
    )
    if token_resp.status_code != 200:
        print(f"[SPOTIFY] Token exchange failed: {token_resp.status_code} {token_resp.text}")
        raise HTTPException(status_code=400, detail=f"Failed to get Spotify tokens: {token_resp.json().get('error_description', token_resp.text[:200])}")

    tokens = token_resp.json()
    user.spotify_access_token = tokens["access_token"]
    user.spotify_refresh_token = tokens.get("refresh_token")
    user.spotify_linked = True
    db.commit()

    return RedirectResponse(url=f"{FRONTEND_SYNC_URL}?provider=spotify&status=connected")


def refresh_spotify_token(user: User, db: Session) -> bool:
    """Refresh the Spotify access token using the refresh token. Returns True on success."""
    if not user.spotify_refresh_token:
        return False
    try:
        resp = httpx.post(
            "https://accounts.spotify.com/api/token",
            data={
                "grant_type": "refresh_token",
                "refresh_token": user.spotify_refresh_token,
                "client_id": SPOTIFY_CLIENT_ID,
                "client_secret": SPOTIFY_CLIENT_SECRET,
            },
            timeout=10,
        )
        if resp.status_code == 200:
            tokens = resp.json()
            user.spotify_access_token = tokens["access_token"]
            if tokens.get("refresh_token"):
                user.spotify_refresh_token = tokens["refresh_token"]
            db.commit()
            print(f"[SPOTIFY] Token refreshed for user {user.id}")
            return True
        else:
            print(f"[SPOTIFY] Token refresh failed: {resp.status_code} {resp.text}")
            return False
    except Exception as e:
        print(f"[SPOTIFY] Token refresh error: {e}")
        return False


def get_spotify_headers(user: User, db: Session) -> dict:
    """Get auth headers, refreshing token if needed."""
    if not user.spotify_access_token:
        raise HTTPException(status_code=400, detail="Spotify not linked")

    # Test if current token works
    test = httpx.get("https://api.spotify.com/v1/me", headers={"Authorization": f"Bearer {user.spotify_access_token}"}, timeout=5)
    if test.status_code == 401:
        if not refresh_spotify_token(user, db):
            raise HTTPException(status_code=401, detail="Spotify token expired. Re-link your account.")

    return {"Authorization": f"Bearer {user.spotify_access_token}"}


@router.get("/search")
def spotify_search(
    q: str,
    type: str = "track",
    limit: int = 10,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search Spotify for tracks, artists, or albums."""
    headers = get_spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/search?q={q}&type={type}&limit={limit}",
        headers=headers,
    )
    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="Spotify token expired. Re-link your account.")
    return resp.json()


@router.get("/track/{spotify_id}", response_model=TrackResponse)
def get_spotify_track(
    spotify_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch a Spotify track and save to our DB."""
    # Check if already in DB
    existing = db.query(Track).filter(Track.provider == "spotify", Track.provider_id == spotify_id).first()
    if existing:
        return existing

    headers = get_spotify_headers(user, db)
    resp = httpx.get(f"https://api.spotify.com/v1/tracks/{spotify_id}", headers=headers)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch from Spotify")

    data = resp.json()

    # Get audio features
    feat_resp = httpx.get(f"https://api.spotify.com/v1/audio-features/{spotify_id}", headers=headers)
    features = None
    if feat_resp.status_code == 200:
        f = feat_resp.json()
        features = {
            "bpm": f.get("tempo"),
            "key": f.get("key"),
            "energy": f.get("energy"),
            "danceability": f.get("danceability"),
            "valence": f.get("valence"),
            "acousticness": f.get("acousticness"),
            "instrumentalness": f.get("instrumentalness"),
            "speechiness": f.get("speechiness"),
            "loudness": f.get("loudness"),
        }

    track = Track(
        title=data["name"],
        artist=", ".join(a["name"] for a in data["artists"]),
        album=data["album"]["name"] if data.get("album") else None,
        duration_ms=data.get("duration_ms"),
        artwork_url=data["album"]["images"][0]["url"] if data.get("album", {}).get("images") else None,
        preview_url=data.get("preview_url"),
        provider="spotify",
        provider_id=spotify_id,
        popularity=data.get("popularity"),
        features=features,
    )
    db.add(track)
    db.commit()
    db.refresh(track)
    return track


@router.get("/me/top-tracks")
def my_top_tracks(
    time_range: str = "medium_term",
    limit: int = 20,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get the user's top tracks from Spotify."""
    headers = get_spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/me/top/tracks?time_range={time_range}&limit={limit}",
        headers=headers,
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch top tracks")
    return resp.json()


@router.get("/me/recently-played")
def my_recently_played(
    limit: int = 20,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get the user's recently played tracks."""
    headers = get_spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/me/player/recently-played?limit={limit}",
        headers=headers,
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch recent plays")
    return resp.json()



@router.get("/me/playlists")
def my_playlists(
    limit: int = 25,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    headers = get_spotify_headers(user, db)
    resp = httpx.get(f"https://api.spotify.com/v1/me/playlists?limit={limit}", headers=headers)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch playlists")
    return resp.json()
