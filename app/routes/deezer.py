"""Deezer API integration — no auth required for public endpoints."""

from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
import httpx

from app.database import get_db
from app.models import User
from app.auth import get_current_user

router = APIRouter(prefix="/deezer", tags=["deezer"])
DEEZER_BASE = "https://api.deezer.com"


def _deezer_get(path: str, params: dict = None, timeout: int = 10):
    """Make a GET request to Deezer API."""
    resp = httpx.get(f"{DEEZER_BASE}{path}", params=params, timeout=timeout)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Deezer API error: {resp.status_code}")
    data = resp.json()
    if "error" in data:
        raise HTTPException(status_code=502, detail=f"Deezer error: {data['error'].get('message', 'Unknown')}")
    return data


def _format_track(t: dict) -> dict:
    """Normalize a Deezer track to our format."""
    return {
        "id": t.get("id"),
        "title": t.get("title", ""),
        "artist": t.get("artist", {}).get("name", "") if isinstance(t.get("artist"), dict) else str(t.get("artist", "")),
        "album": t.get("album", {}).get("title", "") if isinstance(t.get("album"), dict) else "",
        "artwork_url": t.get("album", {}).get("cover_big", "") if isinstance(t.get("album"), dict) else "",
        "preview_url": t.get("preview", ""),
        "duration": t.get("duration", 0),
        "rank": t.get("rank", 0),
        "provider": "deezer",
        "provider_id": str(t.get("id", "")),
        "link": t.get("link", ""),
    }


def _format_artist(a: dict) -> dict:
    """Normalize a Deezer artist."""
    return {
        "id": a.get("id"),
        "name": a.get("name", ""),
        "picture": a.get("picture_big", a.get("picture_medium", a.get("picture", ""))),
        "fans": a.get("nb_fan", 0),
        "albums": a.get("nb_album", 0),
        "link": a.get("link", ""),
        "provider": "deezer",
    }


# --- Search ---
@router.get("/search")
def deezer_search(
    q: str = Query(..., min_length=1),
    type: str = Query("track", pattern="^(track|artist|album)$"),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
):
    """Search Deezer for tracks, artists, or albums."""
    data = _deezer_get(f"/search/{type}", params={"q": q, "limit": limit})
    items = data.get("data", [])

    if type == "track":
        return {"tracks": [_format_track(t) for t in items], "total": data.get("total", len(items))}
    elif type == "artist":
        return {"artists": [_format_artist(a) for a in items], "total": data.get("total", len(items))}
    else:
        return {"results": items, "total": data.get("total", len(items))}


# --- Charts ---
@router.get("/charts")
def deezer_charts(
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
):
    """Get Deezer top charts."""
    data = _deezer_get("/chart/0/tracks", params={"limit": limit})
    tracks = [_format_track(t) for t in data.get("data", [])]
    return {"tracks": tracks}


@router.get("/charts/artists")
def deezer_chart_artists(
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
):
    """Get Deezer top chart artists."""
    data = _deezer_get("/chart/0/artists", params={"limit": limit})
    artists = [_format_artist(a) for a in data.get("data", [])]
    return {"artists": artists}


# --- Trending by Genre ---
@router.get("/genre/{genre_id}/tracks")
def deezer_genre_tracks(
    genre_id: int,
    user: User = Depends(get_current_user),
):
    """Get tracks for a specific genre."""
    # Get genre's editorial charts/artists
    data = _deezer_get(f"/chart/{genre_id}/tracks", params={"limit": 50})
    tracks = [_format_track(t) for t in data.get("data", [])]
    return {"tracks": tracks}


@router.get("/genres")
def deezer_genres(user: User = Depends(get_current_user)):
    """List available Deezer genres."""
    data = _deezer_get("/genre")
    genres = [{"id": g["id"], "name": g["name"], "picture": g.get("picture_big", "")}
              for g in data.get("data", []) if g.get("id", 0) != 0]
    return {"genres": genres}


# --- Artist ---
@router.get("/artist/{artist_id}")
def deezer_artist(
    artist_id: int,
    user: User = Depends(get_current_user),
):
    """Get artist details."""
    data = _deezer_get(f"/artist/{artist_id}")
    return _format_artist(data)


@router.get("/artist/{artist_id}/top")
def deezer_artist_top(
    artist_id: int,
    limit: int = Query(10, ge=1, le=50),
    user: User = Depends(get_current_user),
):
    """Get artist's top tracks."""
    data = _deezer_get(f"/artist/{artist_id}/top", params={"limit": limit})
    tracks = [_format_track(t) for t in data.get("data", [])]
    return {"tracks": tracks}


@router.get("/artist/{artist_id}/related")
def deezer_artist_related(
    artist_id: int,
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
):
    """Get related artists — this is what Spotify killed!"""
    data = _deezer_get(f"/artist/{artist_id}/related", params={"limit": limit})
    artists = [_format_artist(a) for a in data.get("data", [])]
    return {"artists": artists}


# --- Track ---
@router.get("/track/{track_id}")
def deezer_track(
    track_id: int,
    user: User = Depends(get_current_user),
):
    """Get track details."""
    data = _deezer_get(f"/track/{track_id}")
    return _format_track(data)


# --- Library playlists ---
@router.get("/library/playlists")
def deezer_library_playlists(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch the user's Deezer library playlists."""
    apps = dict(user.connected_apps) if isinstance(user.connected_apps, dict) else {}
    dz = apps.get("deezer") if isinstance(apps.get("deezer"), dict) else {}
    access_token = dz.get("access_token", "")
    if not access_token:
        raise HTTPException(status_code=400, detail="Deezer not connected or missing access token")

    data = _deezer_get("/user/me/playlists", params={"access_token": access_token})
    items = data.get("data", [])
    playlists = []
    for p in items:
        playlists.append({
            "id": p.get("id"),
            "name": p.get("title", ""),
            "track_count": p.get("nb_tracks", 0),
            "artwork_url": p.get("picture_big", p.get("picture_medium", p.get("picture", ""))),
            "description": p.get("description", ""),
        })

    return {"playlists": playlists}
