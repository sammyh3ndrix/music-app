from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from app.database import get_db
from app.auth import get_current_user
from app.models import User, Playlist, PlaylistItem, Like

router = APIRouter(prefix="/playlists", tags=["playlists"])


@router.get("/public/discover")
def discover_public_playlists(
    limit: int = 20,
    offset: int = 0,
    genre: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(Playlist).filter(
        or_(Playlist.visibility == "public", Playlist.is_public == True)
    )

    if genre:
        # Filter playlists that have at least one track with the given genre
        query = query.filter(
            Playlist.id.in_(
                db.query(PlaylistItem.playlist_id)
                .filter(PlaylistItem.genre.ilike(f"%{genre}%"))
                .subquery()
            )
        )

    rows = (
        query
        .order_by(Playlist.like_count.desc(), Playlist.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    if not rows:
        return []

    # Batch fetch track counts
    playlist_ids = [p.id for p in rows]
    counts = dict(
        db.query(PlaylistItem.playlist_id, func.count(PlaylistItem.id))
        .filter(PlaylistItem.playlist_id.in_(playlist_ids))
        .group_by(PlaylistItem.playlist_id)
        .all()
    )

    # Batch fetch creators
    user_ids = list({p.user_id for p in rows})
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}

    out = []
    for p in rows:
        creator = users.get(p.user_id)
        if not creator:
            continue
        out.append({
            "id": p.id,
            "name": p.name,
            "description": p.description,
            "cover_image": p.cover_image,
            "like_count": p.like_count or 0,
            "track_count": counts.get(p.id, 0),
            "creator_name": creator.display_name or creator.username,
            "creator_avatar": creator.profile_picture or creator.avatar_url,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        })

    return out


@router.post("/{playlist_id}/like")
def toggle_playlist_like(
    playlist_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")

    existing = (
        db.query(Like)
        .filter(Like.user_id == user.id, Like.playlist_id == playlist_id)
        .first()
    )

    if existing:
        db.delete(existing)
        playlist.like_count = max((playlist.like_count or 0) - 1, 0)
        db.commit()
        return {"liked": False, "like_count": playlist.like_count}
    else:
        db.add(Like(user_id=user.id, playlist_id=playlist_id))
        playlist.like_count = (playlist.like_count or 0) + 1
        db.commit()
        return {"liked": True, "like_count": playlist.like_count}


@router.get("/{playlist_id}/like-status")
def playlist_like_status(
    playlist_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Like)
        .filter(Like.user_id == user.id, Like.playlist_id == playlist_id)
        .first()
    )
    return {"liked": existing is not None}
