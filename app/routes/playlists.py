from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth import get_current_user
from app.models import User, Catalog, Playlist, PlaylistItem, PlaylistShare, PlaylistCollaborator
import httpx
import secrets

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
    # Get track counts in one query
    counts = dict(
        db.query(PlaylistItem.playlist_id, func.count(PlaylistItem.id))
        .filter(PlaylistItem.playlist_id.in_([p.id for p in rows]))
        .group_by(PlaylistItem.playlist_id)
        .all()
    ) if rows else {}
    return [{"id": p.id, "name": p.name, "description": p.description, "cover_image": p.cover_image, "is_public": bool(p.is_public), "created_at": p.created_at.isoformat(), "track_count": counts.get(p.id, 0)} for p in rows]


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


@router.get("/{playlist_id}")
def get_playlist(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_view_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).order_by(PlaylistItem.position).all()
    return {
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "items": [{"id": i.id, "track_id": i.track_id, "upload_id": i.upload_id, "title": i.title, "artist": i.artist, "provider": i.provider, "provider_id": i.provider_id, "duration_ms": i.duration_ms, "artwork_url": i.artwork_url, "genre": i.genre, "mood": i.mood, "popularity": i.popularity, "position": i.position} for i in items],
    }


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


@router.post("/{playlist_id}/export")
def export_placeholder(playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not p or not _can_edit_playlist(p, user.id, db):
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {"status": "queued", "message": "Export/Save actions coming next phase."}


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
