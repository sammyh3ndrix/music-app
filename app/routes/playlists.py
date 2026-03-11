from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth import get_current_user
from app.models import User, Catalog, Playlist, PlaylistItem, PlaylistShare, PlaylistCollaborator
import httpx
import secrets
import random

router = APIRouter(prefix="/playlists", tags=["playlists"])


def _role_for_user(p: Playlist, user_id: int, db: Session) -> str | None:
    if p.user_id == user_id:
        return "owner"
    collab = db.query(PlaylistCollaborator).filter(PlaylistCollaborator.playlist_id == p.id, PlaylistCollaborator.user_id == user_id).first()
    return collab.role if collab else None


def _can_view_playlist(p: Playlist, user_id: int, db: Session) -> bool:
    role = _role_for_user(p, user_id, db)
    if role:
        return True
    return p.visibility in ["public", "unlisted"] or bool(p.is_public)


def _can_edit_playlist(p: Playlist, user_id: int, db: Session) -> bool:
    role = _role_for_user(p, user_id, db)
    return role in ["owner", "collaborator"]


def _default_catalog(user: User, db: Session) -> Catalog:
    cat = db.query(Catalog).filter(Catalog.user_id == user.id, Catalog.name == "My Playlists").first()
    if cat:
        return cat
    cat = Catalog(user_id=user.id, name="My Playlists", description="Personal playlists", icon="🎶")
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


GENRE_SEED_MAP = {
    'R&B': 'r-n-b', 'Hip-Hop': 'hip-hop', 'Pop': 'pop', 'Indie': 'indie',
    'Rock': 'rock', 'Electronic': 'electronic', 'Jazz': 'jazz', 'Soul': 'soul',
    'Alternative': 'alternative', 'Latin': 'latin', 'Country': 'country',
    'Classical': 'classical', 'Metal': 'metal', 'Funk': 'funk',
    'Reggae': 'reggae', 'Afrobeats': 'afrobeats',
}


@router.post("/generate")
def generate_playlist(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.routes.spotify import get_spotify_headers

    genres = payload.get("genres") or []
    song_count = min(int(payload.get("song_count", 20)), 100)
    popularity = float(payload.get("popularity", 0.5))

    if not genres:
        raise HTTPException(status_code=422, detail="At least one genre is required")

    if not user.spotify_access_token:
        raise HTTPException(status_code=400, detail="Spotify not linked. Please connect your Spotify account first.")

    headers = get_spotify_headers(user, db)

    # Map genre names to Spotify-friendly search terms
    search_genres = [GENRE_SEED_MAP.get(g, g.lower()) for g in genres]

    # Build diverse search queries using genre + popular terms for better results
    all_tracks = []
    seen_ids = set()
    
    # Use multiple search strategies for variety
    search_modifiers = ["new", "best", "top", "2024", "2023", "hit", ""]
    queries_to_run = []
    for genre_term in search_genres:
        # Pick random modifiers for variety on each generation
        mods = random.sample(search_modifiers, min(3, len(search_modifiers)))
        for mod in mods:
            q = f"{genre_term} {mod}".strip() if mod else genre_term
            queries_to_run.append(q)
    
    random.shuffle(queries_to_run)
    
    for query in queries_to_run:
        if len(all_tracks) >= song_count * 3:
            break
        offset = random.randint(0, 30)
        params = {"q": query, "type": "track", "limit": 50, "offset": offset}
        resp = httpx.get("https://api.spotify.com/v1/search", headers=headers, params=params, timeout=15)
        if resp.status_code != 200:
            continue
        items = (resp.json().get("tracks") or {}).get("items") or []
        for t in items:
            tid = t.get("id")
            if tid and tid not in seen_ids:
                seen_ids.add(tid)
                all_tracks.append(t)

    # Sort by how close to target popularity, then shuffle within acceptable range
    target_pop = int(popularity * 100)
    # Score tracks: prefer those closer to target popularity
    all_tracks.sort(key=lambda t: abs((t.get("popularity") or 50) - target_pop))
    # Take top candidates (2x requested to have variety)
    candidates = all_tracks[:song_count * 2]
    random.shuffle(candidates)
    tracks = candidates[:song_count]
    if not tracks:
        raise HTTPException(status_code=404, detail="No tracks found for the selected genres")

    # Use custom name or auto-generate
    name = (payload.get("name") or "").strip()
    if not name:
        if len(genres) <= 2:
            name = " & ".join(genres) + " Mix"
        else:
            name = f"{genres[0]} Discovery"

    catalog = _default_catalog(user, db)
    p = Playlist(
        catalog_id=catalog.id, user_id=user.id, name=name,
        description=f"Generated from {', '.join(genres)}",
        is_public=False, visibility="private",
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    db.add(PlaylistCollaborator(playlist_id=p.id, user_id=user.id, role="owner"))
    db.commit()

    items_out = []
    total_duration = 0
    for i, t in enumerate(tracks):
        dur = t.get("duration_ms") or 0
        total_duration += dur
        item = PlaylistItem(
            playlist_id=p.id, position=i,
            title=t.get("name", ""),
            artist=", ".join(a.get("name", "") for a in (t.get("artists") or [])),
            provider="spotify",
            provider_id=t.get("id"),
            duration_ms=dur,
            artwork_url=((t.get("album") or {}).get("images") or [{}])[0].get("url"),
            popularity=t.get("popularity"),
        )
        db.add(item)
        items_out.append({
            "title": item.title, "artist": item.artist,
            "provider": "spotify", "provider_id": item.provider_id,
            "duration_ms": dur, "artwork_url": item.artwork_url,
            "popularity": item.popularity, "position": i,
        })
    db.commit()

    return {
        "id": p.id, "name": p.name, "track_count": len(items_out),
        "tracks": items_out, "duration_ms": total_duration,
    }


@router.patch("/{playlist_id}/rename")
def rename_playlist(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    new_name = (payload.get("name") or "").strip()
    if not new_name:
        raise HTTPException(status_code=422, detail="Name cannot be empty")
    p.name = new_name
    db.commit()
    return {"id": p.id, "name": p.name}


@router.post("/{playlist_id}/shuffle")
def shuffle_playlist(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
    positions = list(range(len(items)))
    random.shuffle(positions)
    for item, pos in zip(items, positions):
        item.position = pos
    db.commit()

    items_sorted = sorted(items, key=lambda x: x.position)
    return {
        "id": p.id,
        "items": [
            {"id": it.id, "track_id": it.track_id, "upload_id": it.upload_id,
             "title": it.title, "artist": it.artist, "provider": it.provider,
             "provider_id": it.provider_id, "duration_ms": it.duration_ms,
             "artwork_url": it.artwork_url, "genre": it.genre, "mood": it.mood,
             "popularity": it.popularity, "position": it.position}
            for it in items_sorted
        ],
    }


@router.get("/synced/spotify")
def spotify_synced_playlists(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.spotify_linked or not user.spotify_access_token:
        return {"connected": False, "results": []}

    r = httpx.get(
        "https://api.spotify.com/v1/me/playlists?limit=25",
        headers={"Authorization": f"Bearer {user.spotify_access_token}"},
        timeout=15,
    )
    # Auto-refresh expired token and retry
    if r.status_code == 401 and user.spotify_refresh_token:
        from app.routes.spotify import refresh_spotify_token
        if refresh_spotify_token(user, db):
            r = httpx.get(
                "https://api.spotify.com/v1/me/playlists?limit=25",
                headers={"Authorization": f"Bearer {user.spotify_access_token}"},
                timeout=15,
            )
    if r.status_code != 200:
        import logging
        logging.warning(f"Spotify playlists fetch failed: status={r.status_code} body={r.text[:500]}")
        return {"connected": True, "results": [], "error": "spotify_fetch_failed", "status_code": r.status_code, "detail": r.text[:200]}

    items = r.json().get("items", [])
    results = [
        {
            "id": p.get("id"),
            "name": p.get("name"),
            "track_count": p.get("tracks", {}).get("total", 0),
            "image": (p.get("images") or [{}])[0].get("url"),
            "owner": p.get("owner", {}).get("display_name"),
            "url": p.get("external_urls", {}).get("spotify"),
        }
        for p in items
    ]
    return {"connected": True, "results": results}


@router.get("/local")
def list_local_playlists(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from sqlalchemy import func
    rows = db.query(Playlist).filter(Playlist.user_id == user.id).order_by(Playlist.created_at.desc()).all()
    if not rows:
        return []
    pids = [p.id for p in rows]
    # Get track counts and durations in one query
    counts = dict(
        db.query(PlaylistItem.playlist_id, func.count(PlaylistItem.id))
        .filter(PlaylistItem.playlist_id.in_(pids))
        .group_by(PlaylistItem.playlist_id)
        .all()
    )
    durations = dict(
        db.query(PlaylistItem.playlist_id, func.coalesce(func.sum(PlaylistItem.duration_ms), 0))
        .filter(PlaylistItem.playlist_id.in_(pids))
        .group_by(PlaylistItem.playlist_id)
        .all()
    )
    return [{"id": p.id, "name": p.name, "description": p.description, "cover_image": p.cover_image, "is_public": bool(p.is_public), "created_at": p.created_at.isoformat(), "track_count": counts.get(p.id, 0), "duration_ms": durations.get(p.id, 0)} for p in rows]


@router.post("/local")
def create_local_playlist(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    name = (payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Playlist name is required")

    tracks = payload.get("tracks") or []
    catalog = _default_catalog(user, db)
    p = Playlist(catalog_id=catalog.id, user_id=user.id, name=name, description=payload.get("description"), cover_image=payload.get("cover_image"), is_public=bool(payload.get("is_public", False)), visibility=(payload.get("visibility") or ("public" if payload.get("is_public") else "private")))
    db.add(p)
    db.commit()
    db.refresh(p)
    db.add(PlaylistCollaborator(playlist_id=p.id, user_id=user.id, role="owner"))
    db.commit()

    for i, t in enumerate(tracks):
        item = PlaylistItem(playlist_id=p.id, position=i, track_id=t.get("track_id"), upload_id=t.get("upload_id"), title=t.get("title"), artist=t.get("artist"), provider=t.get("provider"), provider_id=t.get("provider_id"), duration_ms=t.get("duration_ms"), artwork_url=t.get("artwork_url"), genre=t.get("genre"), mood=t.get("mood"), popularity=t.get("popularity"))
        db.add(item)
    db.commit()

    return {"id": p.id, "name": p.name, "description": p.description, "cover_image": p.cover_image, "is_public": bool(p.is_public), "item_count": len(tracks)}


@router.post("/import")
def import_playlist(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Import a playlist from an external provider (Spotify, Deezer, YouTube, etc.)."""
    provider = (payload.get("provider") or "").strip().lower()
    url = (payload.get("url") or "").strip()
    playlist_id_ext = (payload.get("playlist_id") or "").strip()

    if not provider or not playlist_id_ext:
        raise HTTPException(status_code=422, detail="provider and playlist_id are required")

    playlist_name = "Imported Playlist"
    tracks = []

    if provider == "spotify":
        if not user.spotify_access_token:
            raise HTTPException(status_code=400, detail="Spotify not connected. Please link your Spotify account first.")
        from app.routes.spotify import get_spotify_headers
        headers = get_spotify_headers(user, db)

        # Fetch playlist info
        info_resp = httpx.get(f"https://api.spotify.com/v1/playlists/{playlist_id_ext}", headers=headers, timeout=15)
        if info_resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"Failed to fetch Spotify playlist (status {info_resp.status_code})")
        info = info_resp.json()
        playlist_name = info.get("name", "Spotify Import")

        # Fetch tracks (paginated)
        next_url = f"https://api.spotify.com/v1/playlists/{playlist_id_ext}/tracks?limit=100"
        while next_url:
            tr_resp = httpx.get(next_url, headers=headers, timeout=15)
            if tr_resp.status_code != 200:
                break
            data = tr_resp.json()
            for item in data.get("items", []):
                t = item.get("track")
                if not t or not t.get("id"):
                    continue
                tracks.append({
                    "title": t.get("name", ""),
                    "artist": ", ".join(a.get("name", "") for a in (t.get("artists") or [])),
                    "provider": "spotify",
                    "provider_id": t["id"],
                    "duration_ms": t.get("duration_ms"),
                    "artwork_url": ((t.get("album") or {}).get("images") or [{}])[0].get("url"),
                })
            next_url = data.get("next")

    elif provider == "deezer":
        info_resp = httpx.get(f"https://api.deezer.com/playlist/{playlist_id_ext}", timeout=15)
        if info_resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Failed to fetch Deezer playlist")
        info = info_resp.json()
        if "error" in info:
            raise HTTPException(status_code=502, detail=info["error"].get("message", "Deezer API error"))
        playlist_name = info.get("title", "Deezer Import")

        for t in (info.get("tracks") or {}).get("data") or []:
            tracks.append({
                "title": t.get("title", ""),
                "artist": (t.get("artist") or {}).get("name", ""),
                "provider": "deezer",
                "provider_id": str(t.get("id", "")),
                "duration_ms": (t.get("duration") or 0) * 1000,
                "artwork_url": (t.get("album") or {}).get("cover_medium"),
            })

    elif provider == "youtube":
        # Use YouTube Data API v3 if key is available
        import os
        yt_key = os.getenv("YOUTUBE_API_KEY")
        if not yt_key:
            raise HTTPException(status_code=501, detail="YouTube import coming soon — API key not configured")

        # Get playlist info
        info_resp = httpx.get("https://www.googleapis.com/youtube/v3/playlists", params={
            "part": "snippet", "id": playlist_id_ext, "key": yt_key,
        }, timeout=15)
        if info_resp.status_code == 200:
            items = info_resp.json().get("items", [])
            if items:
                playlist_name = items[0].get("snippet", {}).get("title", "YouTube Import")

        # Get playlist items (paginated)
        page_token = None
        while True:
            params = {"part": "snippet", "playlistId": playlist_id_ext, "maxResults": 50, "key": yt_key}
            if page_token:
                params["pageToken"] = page_token
            tr_resp = httpx.get("https://www.googleapis.com/youtube/v3/playlistItems", params=params, timeout=15)
            if tr_resp.status_code != 200:
                break
            data = tr_resp.json()
            for item in data.get("items", []):
                snippet = item.get("snippet", {})
                vid = (snippet.get("resourceId") or {}).get("videoId", "")
                tracks.append({
                    "title": snippet.get("title", ""),
                    "artist": snippet.get("videoOwnerChannelTitle", "").replace(" - Topic", ""),
                    "provider": "youtube",
                    "provider_id": vid,
                    "artwork_url": ((snippet.get("thumbnails") or {}).get("medium") or {}).get("url"),
                })
            page_token = data.get("nextPageToken")
            if not page_token:
                break

    elif provider == "soundcloud":
        raise HTTPException(status_code=501, detail="SoundCloud import coming soon")

    elif provider == "apple_music":
        raise HTTPException(status_code=501, detail="Apple Music import coming soon")

    else:
        raise HTTPException(status_code=422, detail=f"Unsupported provider: {provider}")

    if not tracks:
        raise HTTPException(status_code=400, detail="No tracks found in the playlist")

    # Create local playlist with imported tracks
    catalog = _default_catalog(user, db)
    p = Playlist(
        catalog_id=catalog.id, user_id=user.id,
        name=playlist_name,
        description=f"Imported from {provider.title()}",
        is_public=False, visibility="private",
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    db.add(PlaylistCollaborator(playlist_id=p.id, user_id=user.id, role="owner"))
    db.commit()

    for i, t in enumerate(tracks):
        db.add(PlaylistItem(
            playlist_id=p.id, position=i,
            title=t.get("title"), artist=t.get("artist"),
            provider=t.get("provider"), provider_id=t.get("provider_id"),
            duration_ms=t.get("duration_ms"), artwork_url=t.get("artwork_url"),
        ))
    db.commit()

    return {"success": True, "playlist_id": p.id, "name": playlist_name, "track_count": len(tracks)}


@router.get("/{playlist_id}")
def get_playlist(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_view_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    total_duration = sum((i.duration_ms or 0) for i in items)
    return {
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "is_public": bool(p.is_public),
        "visibility": p.visibility or ("public" if p.is_public else "private"),
        "like_count": getattr(p, "like_count", 0) or 0,
        "duration_ms": total_duration,
        "items": [{"id": i.id, "track_id": i.track_id, "upload_id": i.upload_id, "title": i.title, "artist": i.artist, "provider": i.provider, "provider_id": i.provider_id, "duration_ms": i.duration_ms, "artwork_url": i.artwork_url, "genre": i.genre, "mood": i.mood, "popularity": i.popularity, "position": i.position} for i in items],
    }


@router.post("/{playlist_id}/toggle-visibility")
def toggle_playlist_visibility(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Toggle playlist between public and private."""
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    if p.visibility == "public" or p.is_public:
        p.visibility = "private"
        p.is_public = False
    else:
        p.visibility = "public"
        p.is_public = True
    db.commit()
    return {"id": p.id, "is_public": bool(p.is_public), "visibility": p.visibility}


@router.post("/{playlist_id}/share")
def share_playlist(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    existing = db.query(PlaylistShare).filter(PlaylistShare.playlist_id == p.id, PlaylistShare.owner_id == user.id).first()
    if existing:
        token = existing.share_token
    else:
        token = secrets.token_urlsafe(12)
        db.add(PlaylistShare(playlist_id=p.id, owner_id=user.id, share_token=token))
        db.commit()

    return {"share_token": token, "share_url": f"/playlists/shared/{token}"}


@router.get("/shared/{token}")
def view_shared_playlist(token: str, db: Session = Depends(get_db)):
    share = db.query(PlaylistShare).filter(PlaylistShare.share_token == token).first()
    if not share:
        raise HTTPException(status_code=404, detail="Shared playlist not found")

    p = db.query(Playlist).filter(Playlist.id == share.playlist_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Playlist missing")
    owner = db.query(User).filter(User.id == p.user_id).first()
    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    return {
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "owner": owner.username if owner else "unknown",
        "items": [{"track_id": i.track_id, "upload_id": i.upload_id, "title": i.title, "artist": i.artist, "provider": i.provider, "provider_id": i.provider_id, "duration_ms": i.duration_ms, "artwork_url": i.artwork_url, "genre": i.genre, "mood": i.mood, "popularity": i.popularity, "position": i.position} for i in items],
    }


@router.post("/{playlist_id}/match-check")
def playlist_match_check(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Pass tracks as [{title,artist}] and we check Deezer availability."""
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    tracks = payload.get("tracks") or []
    out = []
    for t in tracks[:100]:
        q = f"{t.get('artist','')} {t.get('title','')}".strip()
        if not q:
            continue
        try:
            r = httpx.get("https://api.deezer.com/search", params={"q": q, "limit": 1}, timeout=10)
            data = r.json().get("data", []) if r.status_code == 200 else []
            if data:
                hit = data[0]
                out.append({"title": t.get("title"), "artist": t.get("artist"), "matched": True, "provider": "deezer", "match_title": hit.get("title"), "match_artist": (hit.get("artist") or {}).get("name")})
            else:
                out.append({"title": t.get("title"), "artist": t.get("artist"), "matched": False})
        except Exception:
            out.append({"title": t.get("title"), "artist": t.get("artist"), "matched": False, "error": "lookup_failed"})

    matched = sum(1 for x in out if x.get("matched"))
    return {"total": len(out), "matched": matched, "unmatched": len(out) - matched, "results": out}


@router.post("/{playlist_id}/export-apple")
def export_to_apple_music(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.routes.integrations import _apple_dev_token, _connected_apps

    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    apps = _connected_apps(user)
    am = apps.get("apple_music") if isinstance(apps.get("apple_music"), dict) else {}
    user_token = am.get("user_token")
    if not user_token:
        raise HTTPException(status_code=400, detail="Apple Music not connected. Please connect your account first.")

    dev_token = _apple_dev_token()
    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    if not items:
        raise HTTPException(status_code=400, detail="Playlist has no tracks to export")

    headers = {"Authorization": f"Bearer {dev_token}", "Music-User-Token": user_token}
    matched_ids = []
    unmatched = []

    for item in items:
        title = (item.title or "").strip()
        artist = (item.artist or "").strip()
        term = f"{title} {artist}".strip()
        if not term:
            unmatched.append({"title": title, "artist": artist, "reason": "empty_query"})
            continue
        try:
            r = httpx.get(
                "https://api.music.apple.com/v1/catalog/us/search",
                params={"term": term, "types": "songs", "limit": 1},
                headers=headers,
                timeout=10,
            )
            if r.status_code == 200:
                results = r.json().get("results", {}).get("songs", {}).get("data", [])
                if results:
                    matched_ids.append(results[0]["id"])
                else:
                    unmatched.append({"title": title, "artist": artist, "reason": "no_match"})
            else:
                unmatched.append({"title": title, "artist": artist, "reason": f"search_error_{r.status_code}"})
        except Exception:
            unmatched.append({"title": title, "artist": artist, "reason": "request_failed"})

    if not matched_ids:
        return {"status": "no_matches", "matched": 0, "unmatched": len(items), "unmatched_tracks": unmatched}

    playlist_body = {
        "attributes": {
            "name": p.name or "Exported Playlist",
            "description": p.description or "Exported from music app",
        },
        "relationships": {
            "tracks": {
                "data": [{"id": cid, "type": "songs"} for cid in matched_ids],
            },
        },
    }

    try:
        cr = httpx.post(
            "https://api.music.apple.com/v1/me/library/playlists",
            json=playlist_body,
            headers={**headers, "Content-Type": "application/json"},
            timeout=15,
        )
        if cr.status_code not in (200, 201):
            raise HTTPException(status_code=502, detail=f"Apple Music playlist creation failed ({cr.status_code}): {cr.text[:200]}")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Apple Music playlist creation request failed: {e}")

    return {
        "status": "exported",
        "matched": len(matched_ids),
        "unmatched": len(unmatched),
        "total": len(items),
        "unmatched_tracks": unmatched,
    }


@router.post("/{playlist_id}/export-spotify")
def export_to_spotify(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.models import Track

    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    if not user.spotify_access_token:
        raise HTTPException(status_code=400, detail="Spotify not connected")

    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    if not items:
        raise HTTPException(status_code=400, detail="Playlist is empty")

    headers = {"Authorization": f"Bearer {user.spotify_access_token}"}

    def _spotify_get(url, params=None):
        r = httpx.get(url, headers=headers, params=params, timeout=15)
        if r.status_code == 401 and user.spotify_refresh_token:
            from app.routes.spotify import refresh_spotify_token
            if refresh_spotify_token(user, db):
                headers["Authorization"] = f"Bearer {user.spotify_access_token}"
                r = httpx.get(url, headers=headers, params=params, timeout=15)
        return r

    def _spotify_post(url, json_body=None):
        r = httpx.post(url, headers=headers, json=json_body, timeout=15)
        if r.status_code == 401 and user.spotify_refresh_token:
            from app.routes.spotify import refresh_spotify_token
            if refresh_spotify_token(user, db):
                headers["Authorization"] = f"Bearer {user.spotify_access_token}"
                r = httpx.post(url, headers=headers, json=json_body, timeout=15)
        return r

    # Resolve Spotify URIs for each track
    track_uris = []
    unmatched = []
    for item in items:
        uri = None
        if item.provider == "spotify" and item.provider_id:
            uri = f"spotify:track:{item.provider_id}"
        elif item.track_id:
            track = db.query(Track).filter(Track.id == item.track_id).first()
            if track and track.provider == "spotify" and track.provider_id:
                uri = f"spotify:track:{track.provider_id}"

        if not uri:
            q = f"{item.title or ''} {item.artist or ''}".strip()
            if q:
                r = _spotify_get("https://api.spotify.com/v1/search", params={"q": q, "type": "track", "limit": 1})
                if r.status_code == 200:
                    hits = r.json().get("tracks", {}).get("items", [])
                    if hits:
                        uri = hits[0]["uri"]

        if uri:
            track_uris.append(uri)
        else:
            unmatched.append({"title": item.title, "artist": item.artist})

    if not track_uris:
        raise HTTPException(status_code=400, detail="No tracks could be matched on Spotify")

    # Get user's Spotify ID
    me_resp = _spotify_get("https://api.spotify.com/v1/me")
    if me_resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to get Spotify user info")
    spotify_user_id = me_resp.json()["id"]

    # Create playlist
    create_resp = _spotify_post(
        f"https://api.spotify.com/v1/users/{spotify_user_id}/playlists",
        json_body={"name": p.name, "description": p.description or "", "public": False},
    )
    if create_resp.status_code not in (200, 201):
        raise HTTPException(status_code=502, detail="Failed to create Spotify playlist")
    sp_playlist = create_resp.json()
    sp_playlist_id = sp_playlist["id"]

    # Add tracks in batches of 100
    for i in range(0, len(track_uris), 100):
        batch = track_uris[i : i + 100]
        add_resp = _spotify_post(
            f"https://api.spotify.com/v1/playlists/{sp_playlist_id}/tracks",
            json_body={"uris": batch},
        )
        if add_resp.status_code not in (200, 201):
            import logging
            logging.warning(f"Failed to add batch {i // 100} to Spotify playlist: {add_resp.text[:200]}")

    return {
        "spotify_url": sp_playlist.get("external_urls", {}).get("spotify"),
        "matched": len(track_uris),
        "unmatched": len(unmatched),
        "unmatched_tracks": unmatched,
        "playlist_id": sp_playlist_id,
    }


@router.post("/{playlist_id}/export-deezer")
def export_to_deezer(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    import json as _json

    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    # Get Deezer access token from connected_apps JSON
    deezer_token = None
    if user.connected_apps:
        try:
            apps = user.connected_apps if isinstance(user.connected_apps, dict) else _json.loads(user.connected_apps)
            deezer_token = (apps.get("deezer") or {}).get("access_token")
        except Exception:
            pass
    if not deezer_token:
        raise HTTPException(status_code=400, detail="Deezer not connected")

    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    if not items:
        raise HTTPException(status_code=400, detail="Playlist is empty")

    # Search Deezer for each track
    matched_ids = []
    unmatched = []
    for item in items:
        q = f"{item.title or ''} {item.artist or ''}".strip()
        if not q:
            unmatched.append({"title": item.title, "artist": item.artist})
            continue
        try:
            r = httpx.get("https://api.deezer.com/search", params={"q": q, "limit": 1}, timeout=10)
            data = r.json().get("data", []) if r.status_code == 200 else []
            if data:
                matched_ids.append(str(data[0]["id"]))
            else:
                unmatched.append({"title": item.title, "artist": item.artist})
        except Exception:
            unmatched.append({"title": item.title, "artist": item.artist})

    if not matched_ids:
        raise HTTPException(status_code=400, detail="No tracks could be matched on Deezer")

    # Create Deezer playlist
    create_resp = httpx.post(
        "https://api.deezer.com/user/me/playlists",
        params={"title": p.name, "access_token": deezer_token},
        timeout=15,
    )
    if create_resp.status_code != 200 or "id" not in create_resp.json():
        raise HTTPException(status_code=502, detail="Failed to create Deezer playlist")
    dz_playlist_id = create_resp.json()["id"]

    # Add tracks
    add_resp = httpx.post(
        f"https://api.deezer.com/playlist/{dz_playlist_id}/tracks",
        params={"songs": ",".join(matched_ids), "access_token": deezer_token},
        timeout=15,
    )
    if add_resp.status_code != 200:
        import logging
        logging.warning(f"Failed to add tracks to Deezer playlist: {add_resp.text[:200]}")

    return {
        "deezer_url": f"https://www.deezer.com/playlist/{dz_playlist_id}",
        "matched": len(matched_ids),
        "unmatched": len(unmatched),
        "unmatched_tracks": unmatched,
    }


@router.get("/public/search")
def public_playlist_search(
    q: str = "",
    mood: str | None = None,
    genre: str | None = None,
    popularity: str | None = None,
    limit: int = 20,
    db: Session = Depends(get_db),
):
    query = db.query(Playlist).filter((Playlist.visibility == "public") | (Playlist.is_public == True))
    if q:
        query = query.filter(Playlist.name.ilike(f"%{q}%"))
    rows = query.order_by(Playlist.created_at.desc()).limit(limit).all()

    out = []
    for p in rows:
        owner = db.query(User).filter(User.id == p.user_id, User.is_public == True).first()
        if not owner:
            continue
        items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
        out.append({
            "id": p.id,
            "name": p.name,
            "cover_image": p.cover_image,
            "description": p.description,
            "track_count": len(items),
            "creator": {"username": owner.username, "display_name": owner.display_name, "profile_picture": owner.profile_picture or owner.avatar_url},
            "mood": mood,
            "genre": genre,
            "popularity": popularity,
        })

    return {"results": out}


@router.patch("/{playlist_id}")
def update_playlist(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    if "name" in payload and payload["name"]:
        p.name = payload["name"]
    if "description" in payload:
        p.description = payload["description"]
    if "cover_image" in payload:
        p.cover_image = payload["cover_image"]
    if "is_public" in payload:
        p.is_public = bool(payload["is_public"])
    if "visibility" in payload and payload["visibility"] in ("private", "unlisted", "public"):
        p.visibility = payload["visibility"]
        p.is_public = payload["visibility"] == "public"
    db.commit()
    return {"id": p.id, "name": p.name, "cover_image": p.cover_image, "visibility": p.visibility, "is_public": p.is_public}


@router.delete("/local/{playlist_id}")
def delete_local_playlist(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).delete()
    db.delete(p)
    db.commit()
    return {"status": "deleted"}


def _normalize_savable_track(t: dict) -> dict:
    spotify_id = t.get("spotify_id") or t.get("provider_id") or ""
    title = (t.get("title") or t.get("name") or "").strip()
    artist = (t.get("artist") or ", ".join([a.get("name", "") for a in (t.get("artists") or []) if isinstance(a, dict)]) or "").strip()
    artwork = t.get("artwork") or t.get("image") or t.get("artwork_url") or ((t.get("album") or {}).get("images", [{}])[0].get("url") if isinstance(t.get("album"), dict) else None)
    return {
        "track_id": t.get("track_id"),
        "upload_id": t.get("upload_id"),
        "title": title,
        "artist": artist,
        "provider": t.get("provider") or ("spotify" if spotify_id else None),
        "provider_id": spotify_id or t.get("provider_id"),
        "duration_ms": t.get("duration_ms"),
        "artwork_url": artwork,
        "genre": t.get("genre"),
        "mood": t.get("mood"),
        "popularity": t.get("popularity"),
    }


@router.post("/local/{playlist_id}/tracks")
def add_tracks_local_playlist(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    tracks = payload.get("tracks") or []
    start = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).count()
    for i, t in enumerate(tracks):
        nt = _normalize_savable_track(t)
        db.add(PlaylistItem(playlist_id=p.id, position=start+i, **nt))
    db.commit()
    return {"status": "added", "count": len(tracks)}


@router.post("/{playlist_id}/tracks/bulk")
def add_tracks_bulk(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")

    tracks = payload.get("tracks") or []
    if not tracks:
        return {"status": "ok", "added": 0, "skipped": 0, "total": 0}

    existing = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
    existing_keys = set()
    for it in existing:
        key = (it.provider_id or "", (it.title or "").strip().lower(), (it.artist or "").strip().lower())
        existing_keys.add(key)

    start = len(existing)
    added = 0
    skipped = 0
    seen_batch = set()

    for t in tracks:
        nt = _normalize_savable_track(t)
        if not nt.get("title") and not nt.get("provider_id"):
            skipped += 1
            continue
        key = (nt.get("provider_id") or "", (nt.get("title") or "").strip().lower(), (nt.get("artist") or "").strip().lower())
        if key in existing_keys or key in seen_batch:
            skipped += 1
            continue
        seen_batch.add(key)
        db.add(PlaylistItem(playlist_id=p.id, position=start + added, **nt))
        added += 1

    db.commit()
    return {"status": "ok", "added": added, "skipped": skipped, "total": len(tracks)}


@router.post("/save-from-results")
def save_from_results(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tracks = payload.get("tracks") or []
    if not tracks:
        raise HTTPException(status_code=422, detail="No tracks provided")

    playlist_id = payload.get("playlist_id")
    playlist_name = (payload.get("playlist_name") or "").strip()
    create_if_missing = bool(payload.get("create_if_missing", True))

    p = None
    if playlist_id:
        p = db.query(Playlist).filter(Playlist.id == int(playlist_id)).first()
        if not p or not _can_edit_playlist(p, user.id, db):
            raise HTTPException(status_code=404, detail="Playlist not found")
    else:
        if not playlist_name:
            raise HTTPException(status_code=422, detail="playlist_name is required when playlist_id is not provided")
        p = db.query(Playlist).filter(Playlist.user_id == user.id, Playlist.name == playlist_name).first()
        if not p and create_if_missing:
            catalog = _default_catalog(user, db)
            p = Playlist(catalog_id=catalog.id, user_id=user.id, name=playlist_name, description=f"Saved from {payload.get('source') or 'search'}", is_public=False, visibility="private")
            db.add(p)
            db.commit()
            db.refresh(p)
            db.add(PlaylistCollaborator(playlist_id=p.id, user_id=user.id, role="owner"))
            db.commit()
        elif not p:
            raise HTTPException(status_code=404, detail="Playlist not found")

    # bulk add with dedupe
    existing = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
    existing_keys = {(it.provider_id or "", (it.title or "").strip().lower(), (it.artist or "").strip().lower()) for it in existing}
    start = len(existing)
    added = 0
    skipped = 0
    seen_batch = set()

    for t in tracks:
        nt = _normalize_savable_track(t)
        key = (nt.get("provider_id") or "", (nt.get("title") or "").strip().lower(), (nt.get("artist") or "").strip().lower())
        if key in existing_keys or key in seen_batch:
            skipped += 1
            continue
        seen_batch.add(key)
        db.add(PlaylistItem(playlist_id=p.id, position=start + added, **nt))
        added += 1

    db.commit()
    return {
        "status": "ok",
        "playlist": {"id": p.id, "name": p.name},
        "added": added,
        "skipped": skipped,
        "total": len(tracks),
        "source": payload.get("source") or "search",
    }


@router.delete("/{playlist_id}/tracks/{item_id}")
def remove_playlist_item(playlist_id: int, item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    item = db.query(PlaylistItem).filter(PlaylistItem.id == item_id, PlaylistItem.playlist_id == p.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Track not found in playlist")
    db.delete(item)
    db.commit()
    return {"status": "deleted", "item_id": item_id}


@router.post("/local/{playlist_id}/reorder")
def reorder_local_playlist(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id, Playlist.user_id == user.id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Playlist not found")

    order = payload.get("order") or []  # list of item ids in desired order
    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
    item_map = {it.id: it for it in items}
    for idx, item_id in enumerate(order):
        it = item_map.get(item_id)
        if it:
            it.position = idx
    db.commit()
    return {"status": "reordered"}


@router.post("/{playlist_id}/collaborators")
def add_collaborator(playlist_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or _role_for_user(p, user.id, db) != "owner":
        raise HTTPException(status_code=403, detail="Only owner can add collaborators")

    username = (payload.get("username") or "").strip()
    role = (payload.get("role") or "viewer").strip()
    if role not in ["viewer", "collaborator"]:
        role = "viewer"
    target = db.query(User).filter(User.username == username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(PlaylistCollaborator).filter(PlaylistCollaborator.playlist_id == p.id, PlaylistCollaborator.user_id == target.id).first()
    if existing:
        existing.role = role
    else:
        db.add(PlaylistCollaborator(playlist_id=p.id, user_id=target.id, role=role))
    db.commit()
    return {"status": "ok", "username": target.username, "role": role}
