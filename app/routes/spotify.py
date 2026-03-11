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
import requests

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "")
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "http://localhost:8000/spotify/callback")

router = APIRouter(prefix="/spotify", tags=["spotify"])


@router.get("/reauth/{user_id}")
def spotify_reauth(user_id: int):
    """Browser-friendly Spotify re-auth (no JWT needed)."""
    if not SPOTIFY_CLIENT_ID:
        raise HTTPException(status_code=500, detail="Spotify not configured")
    scopes = "user-read-private user-read-email user-top-read user-read-recently-played user-library-read playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private"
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

    scopes = "user-read-private user-read-email user-top-read user-read-recently-played user-library-read playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private"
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
            # Update expiry so background job and middleware know when to refresh next
            from datetime import timedelta, timezone
            expires_in = int(tokens.get("expires_in", 3600))
            user.spotify_expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)
            db.commit()
            print(f"[SPOTIFY] Token refreshed for user {user.id}, expires in {expires_in}s")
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

    # For demo/client-credentials users (no refresh token), validate with a public endpoint
    is_client_creds = not user.spotify_refresh_token
    test_url = "https://api.spotify.com/v1/browse/categories?limit=1" if is_client_creds else "https://api.spotify.com/v1/me"
    test = httpx.get(test_url, headers={"Authorization": f"Bearer {user.spotify_access_token}"}, timeout=5)
    if test.status_code == 401:
        if is_client_creds:
            # Re-fetch client credentials token
            from app.auth import _get_or_create_demo_user
            demo = _get_or_create_demo_user(db)
            if demo.spotify_access_token:
                return {"Authorization": f"Bearer {demo.spotify_access_token}"}
            raise HTTPException(status_code=401, detail="Spotify demo token expired")
        if not refresh_spotify_token(user, db):
            raise HTTPException(status_code=401, detail="Spotify token expired. Re-link your account.")

    return {"Authorization": f"Bearer {user.spotify_access_token}"}


@router.get("/search")
def spotify_search(
    q: str,
    type: str = "track",
    limit: int = 10,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search Spotify for tracks, artists, or albums."""
    headers = get_spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/search?q={q}&type={type}&limit={limit}&offset={offset}",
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


@router.get("/audio-features-batch")
def audio_features_batch(
    ids: str = "",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get audio features for multiple tracks by comma-separated Spotify IDs."""
    if not ids.strip():
        return {"audio_features": []}
    headers = get_spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/audio-features?ids={ids}",
        headers=headers,
        timeout=15,
    )
    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="Spotify token expired")
    if resp.status_code != 200:
        return {"audio_features": []}
    return resp.json()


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

@router.post("/me/save-track")
async def save_track_to_library(body: dict, user=Depends(get_current_user)):
    """Save a track to user's Spotify library (liked songs)."""
    token = _get_token(user)
    track_id = body.get("track_id")
    if not track_id:
        raise HTTPException(400, "track_id required")
    r = requests.put(
        "https://api.spotify.com/v1/me/tracks",
        headers={"Authorization": f"Bearer {token}"},
        json={"ids": [track_id]},
    )
    if r.status_code == 401:
        raise HTTPException(401, "Spotify token expired")
    return {"saved": True, "track_id": track_id}


@router.get("/playlists/{playlist_id}/tracks")
async def get_playlist_tracks(playlist_id: str, request: Request):
    headers = get_spotify_headers(request)
    resp = requests.get(
        f"https://api.spotify.com/v1/playlists/{playlist_id}/tracks",
        headers=headers, params={"limit": 50}
    )
    if resp.status_code != 200:
        return {"items": []}
    return resp.json()

@router.post("/me/create-playlist")
async def create_spotify_playlist(body: dict, user=Depends(get_current_user)):
    """Create a Spotify playlist and add tracks."""
    token = _get_token(user)
    name = body.get("name", "AI Generated Playlist")
    description = body.get("description", "Created by Music Intelligence Lab")
    track_uris = body.get("track_uris", [])
    
    # Get user's Spotify ID
    me_r = requests.get("https://api.spotify.com/v1/me", headers={"Authorization": f"Bearer {token}"})
    if me_r.status_code != 200:
        raise HTTPException(401, "Spotify token expired")
    spotify_user_id = me_r.json().get("id")
    
    # Create playlist
    create_r = requests.post(
        f"https://api.spotify.com/v1/users/{spotify_user_id}/playlists",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={"name": name, "description": description, "public": False},
    )
    if create_r.status_code not in (200, 201):
        raise HTTPException(500, f"Failed to create playlist: {create_r.text}")
    playlist = create_r.json()
    
    # Add tracks if provided
    if track_uris:
        requests.post(
            f"https://api.spotify.com/v1/playlists/{playlist['id']}/tracks",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json={"uris": track_uris[:100]},
        )
    
    return {"playlist_id": playlist["id"], "url": playlist.get("external_urls", {}).get("spotify"), "name": name, "tracks_added": len(track_uris)}


@router.get("/album/{album_id}/tracks")
async def album_tracks(album_id: str, user=Depends(get_current_user), db: Session = Depends(get_db)):
    """Return all tracks for an album with preview URLs."""
    headers = get_spotify_headers(user, db)
    if not headers:
        raise HTTPException(status_code=400, detail="Spotify not connected")

    album_resp = requests.get(f"https://api.spotify.com/v1/albums/{album_id}", headers=headers, timeout=15)
    if album_resp.status_code == 401:
        raise HTTPException(status_code=401, detail="Spotify token expired")
    if album_resp.status_code != 200:
        raise HTTPException(status_code=album_resp.status_code, detail="Failed to fetch album")

    album = album_resp.json()
    image = (album.get("images") or [{}])[0].get("url")
    tracks = []
    for t in (album.get("tracks", {}).get("items") or []):
        tracks.append({
            "id": t.get("id"),
            "name": t.get("name"),
            "title": t.get("name"),
            "artists": t.get("artists") or [],
            "artist": ", ".join(a.get("name", "") for a in (t.get("artists") or [])),
            "duration_ms": t.get("duration_ms"),
            "preview_url": t.get("preview_url"),
            "album": {
                "name": album.get("name"),
                "images": [{"url": image}] if image else []
            },
        })

    return {
        "album": {
            "id": album.get("id"),
            "name": album.get("name"),
            "artist": ", ".join(a.get("name", "") for a in (album.get("artists") or [])),
            "image": image,
            "total_tracks": album.get("total_tracks"),
        },
        "tracks": tracks,
    }


@router.get("/artist/{artist_id}/profile")
async def artist_profile(artist_id: str, user=Depends(get_current_user), db=Depends(get_db)):
    """Get comprehensive artist profile data."""
    headers = get_spotify_headers(user, db)
    import requests as req

    # Fetch artist info
    artist = req.get(f"https://api.spotify.com/v1/artists/{artist_id}", headers=headers).json()

    # Fetch top tracks
    top_tracks = req.get(f"https://api.spotify.com/v1/artists/{artist_id}/top-tracks?market=US", headers=headers).json().get("tracks", [])

    # Fetch albums
    albums = req.get(f"https://api.spotify.com/v1/artists/{artist_id}/albums?include_groups=album,single&market=US&limit=20", headers=headers).json().get("items", [])

    # Fetch featured appearances / collaborations
    appears_on = req.get(f"https://api.spotify.com/v1/artists/{artist_id}/albums?include_groups=appears_on&market=US&limit=20", headers=headers).json().get("items", [])

    # Fallback: derive collaborations from top tracks + search when appears_on is sparse
    if len(appears_on) < 3:
        try:
            collab_albums = []
            target_name = (artist.get("name") or "").lower().strip()

            # From top tracks where main artist is someone else
            for t in top_tracks:
                t_artists = t.get("artists") or []
                if not t_artists:
                    continue
                has_target = any((ar.get("id") == artist_id) or ((ar.get("name") or "").lower().strip() == target_name) for ar in t_artists)
                primary_other = ((t_artists[0].get("id") != artist_id) and ((t_artists[0].get("name") or "").lower().strip() != target_name))
                if has_target and primary_other and t.get("album"):
                    collab_albums.append(t.get("album"))

            # From text search for likely features
            q = artist.get("name") or ""
            sr = req.get(f"https://api.spotify.com/v1/search?q={q}&type=track&limit=30&market=US", headers=headers).json()
            for t in (sr.get("tracks", {}).get("items", []) or []):
                t_artists = t.get("artists") or []
                if not t_artists:
                    continue
                has_target = any((ar.get("id") == artist_id) or ((ar.get("name") or "").lower().strip() == target_name) for ar in t_artists)
                primary_other = ((t_artists[0].get("id") != artist_id) and ((t_artists[0].get("name") or "").lower().strip() != target_name))
                if has_target and primary_other and t.get("album"):
                    collab_albums.append(t.get("album"))

            # Deduplicate by album id
            seen = set(a.get("id") for a in appears_on if a.get("id"))
            for al in collab_albums:
                aid = al.get("id")
                if aid and aid not in seen:
                    appears_on.append(al)
                    seen.add(aid)
        except Exception:
            pass

    # Build guest feature tracks by scanning broader track search pages
    guest_tracks = []
    try:
        target_name = (artist.get("name") or "").lower().strip()
        seen_tracks = set()
        q = artist.get("name") or ""
        for off in (0, 50, 100, 150):
            sr = req.get(f"https://api.spotify.com/v1/search?q={q}&type=track&limit=50&offset={off}&market=US", headers=headers).json()
            for t in (sr.get("tracks", {}).get("items", []) or []):
                tid = t.get("id")
                if not tid or tid in seen_tracks:
                    continue
                t_artists = t.get("artists") or []
                if not t_artists:
                    continue
                has_target = any((ar.get("id") == artist_id) or ((ar.get("name") or "").lower().strip() == target_name) for ar in t_artists)
                primary_other = ((t_artists[0].get("id") != artist_id) and ((t_artists[0].get("name") or "").lower().strip() != target_name))
                if has_target and primary_other:
                    seen_tracks.add(tid)
                    guest_tracks.append({
                        "id": tid,
                        "name": t.get("name"),
                        "album": t.get("album", {}).get("name"),
                        "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
                        "preview_url": t.get("preview_url"),
                        "duration_ms": t.get("duration_ms"),
                        "popularity": t.get("popularity"),
                        "primary_artist": (t_artists[0].get("name") if t_artists else None),
                        "artists": [{"id": ar.get("id"), "name": ar.get("name")} for ar in t_artists],
                    })
    except Exception:
        guest_tracks = []

    # Fetch related artists
    related = req.get(f"https://api.spotify.com/v1/artists/{artist_id}/related-artists", headers=headers).json().get("artists", [])[:8]

    return {
        "artist": {
            "id": artist.get("id"),
            "name": artist.get("name"),
            "genres": artist.get("genres", []),
            "popularity": artist.get("popularity"),
            "followers": artist.get("followers", {}).get("total"),
            "images": artist.get("images", []),
            "external_urls": artist.get("external_urls", {}),
        },
        "top_tracks": [{
            "id": t.get("id"),
            "name": t.get("name"),
            "album": t.get("album", {}).get("name"),
            "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
            "popularity": t.get("popularity"),
            "preview_url": t.get("preview_url"),
            "duration_ms": t.get("duration_ms"),
        } for t in top_tracks[:10]],
        "albums": [{
            "id": a.get("id"),
            "name": a.get("name"),
            "release_date": a.get("release_date"),
            "total_tracks": a.get("total_tracks"),
            "artwork": a.get("images", [{}])[0].get("url"),
            "album_type": a.get("album_type"),
        } for a in albums],
        "guest_tracks": guest_tracks[:40],
        "appears_on": [{
            "id": a.get("id"),
            "name": a.get("name"),
            "release_date": a.get("release_date"),
            "total_tracks": a.get("total_tracks"),
            "artwork": a.get("images", [{}])[0].get("url"),
            "album_type": a.get("album_type"),
            "artists": [{"id": ar.get("id"), "name": ar.get("name")} for ar in (a.get("artists") or [])],
        } for a in appears_on],
        "related_artists": [{
            "id": r.get("id"),
            "name": r.get("name"),
            "genres": r.get("genres", [])[:3],
            "popularity": r.get("popularity"),
            "followers": r.get("followers", {}).get("total"),
            "image": r.get("images", [{}])[0].get("url") if r.get("images") else None,
        } for r in related],
    }
