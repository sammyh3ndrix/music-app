from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, ListenHistory
from app.auth import get_current_user
from collections import Counter

router = APIRouter(prefix="/taste", tags=["taste compare"])


def _get_user_taste(user_id: int, db: Session) -> dict:
    history = db.query(ListenHistory).filter(ListenHistory.user_id == user_id).all()
    artists = Counter()
    genres = Counter()
    track_ids = set()

    for h in history:
        track = db.query(Track).filter(Track.id == h.track_id).first()
        if not track:
            continue
        artist = getattr(track, "artist", None)
        genre = getattr(track, "genre", None)
        if artist:
            artists[artist] += 1
        if genre:
            genres[genre] += 1
        track_ids.add(h.track_id)

    return {"artists": artists, "genres": genres, "track_ids": track_ids, "total_listens": len(history)}


@router.get("/compare/{user_a}/{user_b}")
async def compare_tastes(user_a: int, user_b: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Compare music taste between two users."""
    u_a = db.query(User).filter(User.id == user_a).first()
    u_b = db.query(User).filter(User.id == user_b).first()
    if not u_a or not u_b:
        raise HTTPException(status_code=404, detail="User not found")

    taste_a = _get_user_taste(user_a, db)
    taste_b = _get_user_taste(user_b, db)

    shared_tracks = taste_a["track_ids"] & taste_b["track_ids"]
    all_tracks = taste_a["track_ids"] | taste_b["track_ids"]
    track_overlap = round(len(shared_tracks) / max(len(all_tracks), 1) * 100, 1)

    shared_artists = set(taste_a["artists"].keys()) & set(taste_b["artists"].keys())
    all_artists = set(taste_a["artists"].keys()) | set(taste_b["artists"].keys())
    artist_overlap = round(len(shared_artists) / max(len(all_artists), 1) * 100, 1)

    shared_genres = set(taste_a["genres"].keys()) & set(taste_b["genres"].keys())
    all_genres = set(taste_a["genres"].keys()) | set(taste_b["genres"].keys())
    genre_overlap = round(len(shared_genres) / max(len(all_genres), 1) * 100, 1)

    compatibility = round(artist_overlap * 0.4 + genre_overlap * 0.35 + track_overlap * 0.25, 1)

    unique_a = set(taste_a["artists"].keys()) - set(taste_b["artists"].keys())
    unique_b = set(taste_b["artists"].keys()) - set(taste_a["artists"].keys())

    return {
        "user_a": {"id": user_a, "username": getattr(u_a, "username", None), "total_listens": taste_a["total_listens"]},
        "user_b": {"id": user_b, "username": getattr(u_b, "username", None), "total_listens": taste_b["total_listens"]},
        "compatibility_score": compatibility,
        "track_overlap_pct": track_overlap, "artist_overlap_pct": artist_overlap, "genre_overlap_pct": genre_overlap,
        "shared_artists": list(shared_artists)[:20], "shared_genres": list(shared_genres),
        "unique_to_a": list(unique_a)[:10], "unique_to_b": list(unique_b)[:10],
        "shared_track_count": len(shared_tracks),
    }
