from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models import Upload, Like, ListenHistory
from app.auth import get_current_user

router = APIRouter(prefix="/artist-studio", tags=["artist-studio"])


@router.get("/tracks")
def get_artist_tracks(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Get all tracks uploaded by the current artist."""
    uploads = (
        db.query(Upload)
        .filter(Upload.user_id == user.id)
        .order_by(Upload.created_at.desc())
        .all()
    )
    return [
        {
            "id": u.id,
            "title": u.title or u.original_name,
            "artist": u.artist or user.username,
            "genre": u.genre,
            "release_date": u.release_date,
            "duration_sec": u.duration_sec,
            "features": u.features,
            "mood": u.mood,
            "has_808": u.has_808,
            "sentiment": u.sentiment,
            "play_count": u.play_count or 0,
            "like_count": u.like_count or 0,
            "engagement_score": u.engagement_score or 0.0,
            "artwork_url": u.artwork_url,
            "status": u.status,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in uploads
    ]


@router.get("/tracks/{upload_id}")
def get_track_detail(upload_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Get detailed analytics for a single track."""
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Track not found")

    # Get listen history for this track
    listens = (
        db.query(ListenHistory)
        .filter(ListenHistory.upload_id == upload_id)
        .order_by(ListenHistory.listened_at.desc())
        .limit(100)
        .all()
    )

    likes = db.query(Like).filter(Like.upload_id == upload_id).count()

    return {
        "id": upload.id,
        "title": upload.title or upload.original_name,
        "artist": upload.artist or user.username,
        "genre": upload.genre,
        "release_date": upload.release_date,
        "duration_sec": upload.duration_sec,
        "features": upload.features,
        "mood": upload.mood,
        "has_808": upload.has_808,
        "sentiment": upload.sentiment,
        "play_count": upload.play_count or 0,
        "like_count": likes,
        "engagement_score": upload.engagement_score or 0.0,
        "artwork_url": upload.artwork_url,
        "status": upload.status,
        "created_at": upload.created_at.isoformat() if upload.created_at else None,
        "recent_listens": [
            {"listened_at": lh.listened_at.isoformat()} for lh in listens
        ],
    }


@router.get("/sound-identity")
def get_sound_identity(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Analyze trends across the artist's catalog to build a Sound Identity profile."""
    uploads = (
        db.query(Upload)
        .filter(Upload.user_id == user.id, Upload.status == "done", Upload.features.isnot(None))
        .all()
    )

    if not uploads:
        return {"has_data": False, "message": "Upload and analyze tracks to build your Sound Identity."}

    bpms = []
    keys = []
    energies = []
    brightnesses = []
    moods = []
    sentiments = []
    genres = []
    eight_o_eight_count = 0
    total_plays = 0
    total_likes = 0
    total_duration = 0.0

    for u in uploads:
        f = u.features or {}
        if "bpm" in f:
            bpms.append(f["bpm"])
        if "key" in f:
            keys.append(f["key"])
        if "energy" in f:
            energies.append(f["energy"])
        if "brightness" in f:
            brightnesses.append(f["brightness"])
        if u.mood:
            moods.append(u.mood)
        if u.sentiment:
            sentiments.append(u.sentiment)
        if u.genre:
            genres.append(u.genre)
        if u.has_808:
            eight_o_eight_count += 1
        total_plays += u.play_count or 0
        total_likes += u.like_count or 0
        total_duration += u.duration_sec or 0.0

    def most_common(lst):
        if not lst:
            return None
        from collections import Counter
        return Counter(lst).most_common(1)[0][0]

    avg_bpm = round(sum(bpms) / len(bpms), 1) if bpms else None
    avg_energy = round(sum(energies) / len(energies), 6) if energies else None
    avg_brightness = round(sum(brightnesses) / len(brightnesses), 2) if brightnesses else None

    # Top performing track
    best_track = max(uploads, key=lambda u: (u.play_count or 0) + (u.like_count or 0) * 3)

    return {
        "has_data": True,
        "track_count": len(uploads),
        "total_plays": total_plays,
        "total_likes": total_likes,
        "total_duration_min": round(total_duration / 60, 1),
        "avg_bpm": avg_bpm,
        "bpm_range": [min(bpms), max(bpms)] if bpms else None,
        "dominant_key": most_common(keys),
        "key_distribution": {k: keys.count(k) for k in set(keys)} if keys else {},
        "avg_energy": avg_energy,
        "avg_brightness": avg_brightness,
        "dominant_mood": most_common(moods),
        "mood_distribution": {m: moods.count(m) for m in set(moods)} if moods else {},
        "dominant_sentiment": most_common(sentiments),
        "dominant_genre": most_common(genres),
        "genre_distribution": {g: genres.count(g) for g in set(genres)} if genres else {},
        "eight_o_eight_usage": f"{round(eight_o_eight_count / len(uploads) * 100)}%",
        "top_track": {
            "id": best_track.id,
            "title": best_track.title or best_track.original_name,
            "plays": best_track.play_count or 0,
            "likes": best_track.like_count or 0,
        },
    }


@router.get("/performance")
def get_performance(db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Performance overview: plays, engagement, top tracks."""
    uploads = (
        db.query(Upload)
        .filter(Upload.user_id == user.id)
        .order_by(Upload.created_at.desc())
        .all()
    )

    if not uploads:
        return {"has_data": False}

    total_plays = sum(u.play_count or 0 for u in uploads)
    total_likes = sum(u.like_count or 0 for u in uploads)
    avg_engagement = round(
        sum(u.engagement_score or 0 for u in uploads) / len(uploads), 2
    ) if uploads else 0

    sorted_by_perf = sorted(uploads, key=lambda u: (u.play_count or 0) + (u.like_count or 0) * 3, reverse=True)

    return {
        "has_data": True,
        "total_tracks": len(uploads),
        "total_plays": total_plays,
        "total_likes": total_likes,
        "avg_engagement": avg_engagement,
        "top_tracks": [
            {
                "id": u.id,
                "title": u.title or u.original_name,
                "plays": u.play_count or 0,
                "likes": u.like_count or 0,
                "engagement": u.engagement_score or 0,
            }
            for u in sorted_by_perf[:5]
        ],
    }

@router.get("/albums")
def get_artist_albums(db: Session = Depends(get_db), user=Depends(get_current_user)):
    from app.models import Album
    albums = db.query(Album).filter(Album.user_id == user.id).order_by(Album.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "artwork_url": a.artwork_url,
            "tracks": a.tracks or [],
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in albums
    ]


@router.post("/albums")
def create_artist_album(payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    from app.models import Album
    title = (payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=422, detail="Album title required")

    tracks = payload.get("tracks") or []
    # each track can carry its own artwork_url
    normalized_tracks = [
        {
            "title": (t.get("title") or "Untitled").strip(),
            "artwork_url": t.get("artwork_url"),
            "genre": t.get("genre"),
            "duration_sec": t.get("duration_sec"),
        }
        for t in tracks
    ]

    album = Album(
        user_id=user.id,
        title=title,
        artwork_url=payload.get("artwork_url"),
        tracks=normalized_tracks,
    )
    db.add(album)
    db.commit()
    db.refresh(album)

    return {
        "id": album.id,
        "title": album.title,
        "artwork_url": album.artwork_url,
        "tracks": album.tracks or [],
        "created_at": album.created_at.isoformat() if album.created_at else None,
    }
