from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, distinct, and_
from datetime import datetime, timezone, timedelta
from app.database import get_db
from app.models import Upload, Like, ListenHistory, Release, ReleaseTrack, Credit, Follow, User, CollabInvite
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

# ─── Releases ───────────────────────────────────────────────

@router.post("/releases")
def create_release(payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    title = (payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=422, detail="Release title required")
    release_type = payload.get("release_type", "single")
    if release_type not in ("single", "ep", "album"):
        raise HTTPException(status_code=422, detail="release_type must be single, ep, or album")
    release = Release(
        user_id=user.id,
        title=title,
        release_type=release_type,
        description=payload.get("description"),
        genre=payload.get("genre"),
        release_date=payload.get("release_date"),
        artwork_url=payload.get("artwork_url"),
        status=payload.get("status", "draft"),
    )
    db.add(release)
    db.commit()
    db.refresh(release)
    return _serialize_release(release)


@router.get("/releases")
def list_releases(db: Session = Depends(get_db), user=Depends(get_current_user)):
    releases = db.query(Release).filter(Release.user_id == user.id).order_by(Release.created_at.desc()).all()
    result = []
    for r in releases:
        data = _serialize_release(r)
        data["track_count"] = db.query(ReleaseTrack).filter(ReleaseTrack.release_id == r.id).count()
        result.append(data)
    return result


@router.get("/releases/{release_id}")
def get_release_detail(release_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    release = db.query(Release).filter(Release.id == release_id, Release.user_id == user.id).first()
    if not release:
        raise HTTPException(status_code=404, detail="Release not found")
    data = _serialize_release(release)
    rts = db.query(ReleaseTrack).filter(ReleaseTrack.release_id == release_id).order_by(ReleaseTrack.track_number).all()
    tracks = []
    for rt in rts:
        upload = db.query(Upload).filter(Upload.id == rt.upload_id).first()
        if upload:
            credits = db.query(Credit).filter(Credit.upload_id == upload.id).all()
            tracks.append({
                "upload_id": upload.id,
                "track_number": rt.track_number,
                "disc_number": rt.disc_number,
                "title": upload.title or upload.original_name,
                "artist": upload.artist or user.username,
                "duration_sec": upload.duration_sec,
                "genre": upload.genre,
                "explicit": upload.explicit,
                "status": upload.status,
                "credits": [{"id": c.id, "role": c.role, "person_name": c.person_name} for c in credits],
            })
    data["tracks"] = tracks
    return data


@router.patch("/releases/{release_id}")
def update_release(release_id: int, payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    release = db.query(Release).filter(Release.id == release_id, Release.user_id == user.id).first()
    if not release:
        raise HTTPException(status_code=404, detail="Release not found")
    for field in ("title", "description", "genre", "release_date", "artwork_url", "status"):
        if field in payload:
            setattr(release, field, payload[field])
    db.commit()
    db.refresh(release)
    return _serialize_release(release)


@router.post("/releases/{release_id}/tracks")
def add_track_to_release(release_id: int, payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    release = db.query(Release).filter(Release.id == release_id, Release.user_id == user.id).first()
    if not release:
        raise HTTPException(status_code=404, detail="Release not found")
    upload_id = payload.get("upload_id")
    if not upload_id:
        raise HTTPException(status_code=422, detail="upload_id required")
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    existing = db.query(ReleaseTrack).filter(ReleaseTrack.release_id == release_id, ReleaseTrack.upload_id == upload_id).first()
    if existing:
        existing.track_number = payload.get("track_number", existing.track_number)
        db.commit()
        return {"status": "updated", "track_number": existing.track_number}
    track_number = payload.get("track_number") or (db.query(func.max(ReleaseTrack.track_number)).filter(ReleaseTrack.release_id == release_id).scalar() or 0) + 1
    rt = ReleaseTrack(release_id=release_id, upload_id=upload_id, track_number=track_number, disc_number=payload.get("disc_number", 1))
    db.add(rt)
    upload.release_id = release_id
    db.commit()
    return {"status": "added", "track_number": rt.track_number}


@router.delete("/releases/{release_id}/tracks/{upload_id}")
def remove_track_from_release(release_id: int, upload_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    release = db.query(Release).filter(Release.id == release_id, Release.user_id == user.id).first()
    if not release:
        raise HTTPException(status_code=404, detail="Release not found")
    rt = db.query(ReleaseTrack).filter(ReleaseTrack.release_id == release_id, ReleaseTrack.upload_id == upload_id).first()
    if not rt:
        raise HTTPException(status_code=404, detail="Track not in release")
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if upload:
        upload.release_id = None
    db.delete(rt)
    db.commit()
    return {"status": "removed"}


# ─── Credits ────────────────────────────────────────────────

@router.post("/uploads/{upload_id}/credits")
def add_credits(upload_id: int, payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    credits_list = payload.get("credits", [])
    added = []
    for c in credits_list:
        role = (c.get("role") or "").strip()
        person_name = (c.get("person_name") or "").strip()
        if not role or not person_name:
            continue
        credit = Credit(upload_id=upload_id, role=role, person_name=person_name, credited_user_id=c.get("user_id"))
        db.add(credit)
        db.flush()
        added.append({"id": credit.id, "role": credit.role, "person_name": credit.person_name})
    db.commit()
    return {"added": added}


@router.get("/uploads/{upload_id}/credits")
def get_credits(upload_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    credits = db.query(Credit).filter(Credit.upload_id == upload_id).all()
    return [{"id": c.id, "role": c.role, "person_name": c.person_name} for c in credits]


# ─── Upload metadata update ─────────────────────────────────

@router.patch("/uploads/{upload_id}")
def update_upload_metadata(upload_id: int, payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    for field in ("title", "artist", "genre", "explicit"):
        if field in payload:
            setattr(upload, field, payload[field])
    db.commit()
    db.refresh(upload)
    return {"id": upload.id, "title": upload.title, "artist": upload.artist, "genre": upload.genre, "explicit": upload.explicit}


def _serialize_release(r: Release) -> dict:
    return {
        "id": r.id,
        "title": r.title,
        "release_type": r.release_type,
        "description": r.description,
        "genre": r.genre,
        "release_date": r.release_date,
        "artwork_url": r.artwork_url,
        "status": r.status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


# ─── Dashboard Stats ─────────────────────────────────────────

@router.get("/dashboard-stats")
def get_dashboard_stats(db: Session = Depends(get_db), user=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    thirty_days_ago = now - timedelta(days=30)
    upload_ids = [u.id for u in db.query(Upload.id).filter(Upload.user_id == user.id).all()]

    streams_30d = 0
    if upload_ids:
        streams_30d = db.query(func.count(ListenHistory.id)).filter(
            ListenHistory.upload_id.in_(upload_ids),
            ListenHistory.listened_at >= thirty_days_ago
        ).scalar() or 0

    followers_30d = db.query(func.count(Follow.id)).filter(
        Follow.following_id == user.id,
        Follow.created_at >= thirty_days_ago
    ).scalar() or 0

    saves_30d = 0
    if upload_ids:
        saves_30d = db.query(func.count(Like.id)).filter(
            Like.upload_id.in_(upload_ids),
            Like.created_at >= thirty_days_ago
        ).scalar() or 0

    return {
        "streams_30d": streams_30d,
        "followers_30d": followers_30d,
        "saves_30d": saves_30d,
        "est_revenue_30d": round(streams_30d * 0.004, 2),
    }


# ─── Audience ────────────────────────────────────────────────

@router.get("/audience/stats")
def get_audience_stats(db: Session = Depends(get_db), user=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    seven_days_ago = now - timedelta(days=7)
    fourteen_days_ago = now - timedelta(days=14)
    upload_ids = [u.id for u in db.query(Upload.id).filter(Upload.user_id == user.id).all()]

    if not upload_ids:
        return {
            "total_listeners": 0, "total_listeners_change": 0.0,
            "new_followers": 0, "new_followers_change": 0,
            "avg_listen_time_sec": 0, "avg_listen_time_change": 0,
            "return_rate": 0.0, "return_rate_change": 0.0,
        }

    # Total unique listeners
    total_listeners = db.query(func.count(distinct(ListenHistory.user_id))).filter(
        ListenHistory.upload_id.in_(upload_ids)
    ).scalar() or 0

    listeners_this_week = db.query(func.count(distinct(ListenHistory.user_id))).filter(
        ListenHistory.upload_id.in_(upload_ids),
        ListenHistory.listened_at >= seven_days_ago
    ).scalar() or 0

    listeners_prev_week = db.query(func.count(distinct(ListenHistory.user_id))).filter(
        ListenHistory.upload_id.in_(upload_ids),
        ListenHistory.listened_at >= fourteen_days_ago,
        ListenHistory.listened_at < seven_days_ago
    ).scalar() or 0

    total_listeners_change = 0.0
    if listeners_prev_week > 0:
        total_listeners_change = round(((listeners_this_week - listeners_prev_week) / listeners_prev_week) * 100, 1)

    # Followers
    new_followers = db.query(func.count(Follow.id)).filter(
        Follow.following_id == user.id,
        Follow.created_at >= seven_days_ago
    ).scalar() or 0

    prev_followers = db.query(func.count(Follow.id)).filter(
        Follow.following_id == user.id,
        Follow.created_at >= fourteen_days_ago,
        Follow.created_at < seven_days_ago
    ).scalar() or 0

    new_followers_change = new_followers - prev_followers

    # Avg listen time (use upload duration as proxy since ListenHistory doesn't track duration)
    avg_listen_time_sec = 0
    listen_count = db.query(func.count(ListenHistory.id)).filter(
        ListenHistory.upload_id.in_(upload_ids)
    ).scalar() or 0
    if listen_count > 0:
        total_duration = db.query(func.sum(Upload.duration_sec)).filter(
            Upload.id.in_(upload_ids), Upload.duration_sec.isnot(None)
        ).scalar() or 0
        track_count = len(upload_ids)
        avg_track_len = total_duration / track_count if track_count > 0 else 0
        avg_listen_time_sec = int(avg_track_len * 0.7)  # estimate 70% completion

    # Return rate
    return_listeners = db.query(ListenHistory.user_id).filter(
        ListenHistory.upload_id.in_(upload_ids)
    ).group_by(ListenHistory.user_id).having(func.count(ListenHistory.id) > 1).count()

    return_rate = round((return_listeners / total_listeners) * 100, 1) if total_listeners > 0 else 0.0

    return {
        "total_listeners": total_listeners,
        "total_listeners_change": total_listeners_change,
        "new_followers": new_followers,
        "new_followers_change": new_followers_change,
        "avg_listen_time_sec": avg_listen_time_sec,
        "avg_listen_time_change": 0,
        "return_rate": return_rate,
        "return_rate_change": 0.0,
    }


@router.get("/audience/listens-weekly")
def get_listens_weekly(db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload_ids = [u.id for u in db.query(Upload.id).filter(Upload.user_id == user.id).all()]
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    days = []

    now = datetime.now(timezone.utc)
    # Start of current week (Monday)
    start_of_week = now - timedelta(days=now.weekday())
    start_of_week = start_of_week.replace(hour=0, minute=0, second=0, microsecond=0)

    for i in range(7):
        day_start = start_of_week + timedelta(days=i)
        day_end = day_start + timedelta(days=1)
        count = 0
        if upload_ids:
            count = db.query(func.count(ListenHistory.id)).filter(
                ListenHistory.upload_id.in_(upload_ids),
                ListenHistory.listened_at >= day_start,
                ListenHistory.listened_at < day_end
            ).scalar() or 0
        days.append({"day": day_names[i], "count": count})

    return {"days": days}


@router.get("/audience/follower-growth")
def get_follower_growth(db: Session = Depends(get_db), user=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    total = db.query(func.count(Follow.id)).filter(Follow.following_id == user.id).scalar() or 0
    change_this_week = db.query(func.count(Follow.id)).filter(
        Follow.following_id == user.id,
        Follow.created_at >= now - timedelta(days=7)
    ).scalar() or 0

    history = []
    for i in range(30):
        date = (now - timedelta(days=29 - i)).strftime("%Y-%m-%d")
        day_start = (now - timedelta(days=29 - i)).replace(hour=0, minute=0, second=0, microsecond=0)
        count = db.query(func.count(Follow.id)).filter(
            Follow.following_id == user.id,
            Follow.created_at <= day_start + timedelta(days=1)
        ).scalar() or 0
        history.append({"date": date, "count": count})

    return {"total": total, "change_this_week": change_this_week, "history": history}


@router.get("/audience/locations")
def get_audience_locations(db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload_ids = [u.id for u in db.query(Upload.id).filter(Upload.user_id == user.id).all()]

    if not upload_ids:
        return {"locations": []}

    # Try real data from ListenHistory.city
    location_data = (
        db.query(ListenHistory.city, func.count(ListenHistory.id).label("cnt"))
        .filter(ListenHistory.upload_id.in_(upload_ids), ListenHistory.city.isnot(None))
        .group_by(ListenHistory.city)
        .order_by(func.count(ListenHistory.id).desc())
        .limit(4)
        .all()
    )

    if location_data:
        total = sum(r.cnt for r in location_data)
        return {
            "locations": [
                {"name": r.city, "percentage": round((r.cnt / total) * 100, 1) if total > 0 else 0}
                for r in location_data
            ]
        }

    # Fallback: use listener user cities
    listener_cities = (
        db.query(User.city, func.count(distinct(ListenHistory.user_id)).label("cnt"))
        .join(ListenHistory, ListenHistory.user_id == User.id)
        .filter(ListenHistory.upload_id.in_(upload_ids), User.city.isnot(None))
        .group_by(User.city)
        .order_by(func.count(distinct(ListenHistory.user_id)).desc())
        .limit(4)
        .all()
    )

    if listener_cities:
        total = sum(r.cnt for r in listener_cities)
        return {
            "locations": [
                {"name": r.city, "percentage": round((r.cnt / total) * 100, 1) if total > 0 else 0}
                for r in listener_cities
            ]
        }

    return {"locations": []}


@router.get("/audience/demographics")
def get_audience_demographics(db: Session = Depends(get_db), user=Depends(get_current_user)):
    upload_ids = [u.id for u in db.query(Upload.id).filter(Upload.user_id == user.id).all()]

    if not upload_ids:
        return {"age_groups": [{"range": "18-24", "percentage": 0}, {"range": "25-34", "percentage": 0}, {"range": "35-44", "percentage": 0}, {"range": "45+", "percentage": 0}]}

    current_year = datetime.now().year
    listener_ids = [r[0] for r in db.query(distinct(ListenHistory.user_id)).filter(ListenHistory.upload_id.in_(upload_ids)).all()]

    if not listener_ids:
        return {"age_groups": [{"range": "18-24", "percentage": 0}, {"range": "25-34", "percentage": 0}, {"range": "35-44", "percentage": 0}, {"range": "45+", "percentage": 0}]}

    users_with_age = db.query(User.birth_year).filter(User.id.in_(listener_ids), User.birth_year.isnot(None)).all()
    total = len(users_with_age)

    if total == 0:
        return {"age_groups": [{"range": "18-24", "percentage": 25}, {"range": "25-34", "percentage": 25}, {"range": "35-44", "percentage": 25}, {"range": "45+", "percentage": 25}]}

    buckets = {"18-24": 0, "25-34": 0, "35-44": 0, "45+": 0}
    for (by,) in users_with_age:
        age = current_year - by
        if 18 <= age <= 24:
            buckets["18-24"] += 1
        elif 25 <= age <= 34:
            buckets["25-34"] += 1
        elif 35 <= age <= 44:
            buckets["35-44"] += 1
        elif age >= 45:
            buckets["45+"] += 1

    return {
        "age_groups": [
            {"range": k, "percentage": round((v / total) * 100, 1) if total > 0 else 0}
            for k, v in buckets.items()
        ]
    }


# ─── Collabs ─────────────────────────────────────────────────

@router.get("/collabs/invites")
def get_collab_invites(db: Session = Depends(get_db), user=Depends(get_current_user)):
    invites = db.query(CollabInvite).filter(
        (CollabInvite.from_user_id == user.id) | (CollabInvite.to_user_id == user.id)
    ).order_by(CollabInvite.created_at.desc()).all()

    result = []
    for inv in invites:
        from_user = db.query(User).filter(User.id == inv.from_user_id).first()
        to_user = db.query(User).filter(User.id == inv.to_user_id).first()
        result.append({
            "id": inv.id,
            "from_user_id": inv.from_user_id,
            "to_user_id": inv.to_user_id,
            "from_username": from_user.username if from_user else None,
            "from_display_name": from_user.display_name or (from_user.username if from_user else None),
            "from_avatar_url": from_user.avatar_url if from_user else None,
            "to_username": to_user.username if to_user else None,
            "to_display_name": to_user.display_name or (to_user.username if to_user else None),
            "to_avatar_url": to_user.avatar_url if to_user else None,
            "message": inv.message,
            "status": inv.status,
            "created_at": inv.created_at.isoformat() if inv.created_at else None,
        })
    return result


@router.post("/collabs/invite")
def send_collab_invite(payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    to_user_id = payload.get("to_user_id")
    if not to_user_id:
        raise HTTPException(status_code=422, detail="to_user_id required")
    if to_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot invite yourself")

    target = db.query(User).filter(User.id == to_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(CollabInvite).filter(
        CollabInvite.from_user_id == user.id,
        CollabInvite.to_user_id == to_user_id,
        CollabInvite.status == "pending"
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Invite already pending")

    invite = CollabInvite(
        from_user_id=user.id,
        to_user_id=to_user_id,
        message=payload.get("message"),
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return {"id": invite.id, "status": invite.status}


@router.patch("/collabs/invites/{invite_id}")
def respond_collab_invite(invite_id: int, payload: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    invite = db.query(CollabInvite).filter(CollabInvite.id == invite_id).first()
    if not invite:
        raise HTTPException(status_code=404, detail="Invite not found")
    if invite.to_user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your invite to respond to")

    new_status = payload.get("status")
    if new_status not in ("accepted", "declined"):
        raise HTTPException(status_code=422, detail="status must be accepted or declined")

    invite.status = new_status
    invite.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": invite.id, "status": invite.status}


@router.get("/collabs/suggestions")
def get_collab_suggestions(db: Session = Depends(get_db), user=Depends(get_current_user)):
    # Get this artist's genres from uploads
    my_uploads = db.query(Upload).filter(Upload.user_id == user.id).all()
    my_genres = set(u.genre.lower() for u in my_uploads if u.genre)
    my_upload_ids = [u.id for u in my_uploads]

    # Get my listeners
    my_listeners = set()
    if my_upload_ids:
        my_listeners = {r[0] for r in db.query(distinct(ListenHistory.user_id)).filter(
            ListenHistory.upload_id.in_(my_upload_ids)
        ).all()}

    # Find other artists
    other_artists = db.query(User).filter(User.id != user.id, User.is_artist == True).limit(50).all()

    suggestions = []
    for artist in other_artists:
        artist_uploads = db.query(Upload).filter(Upload.user_id == artist.id).all()
        artist_genres = set(u.genre.lower() for u in artist_uploads if u.genre)
        artist_upload_ids = [u.id for u in artist_uploads]

        # Genre overlap
        genre_overlap = len(my_genres & artist_genres) if my_genres and artist_genres else 0

        # Listener overlap
        overlap_score = 0.0
        if my_listeners and artist_upload_ids:
            artist_listeners = {r[0] for r in db.query(distinct(ListenHistory.user_id)).filter(
                ListenHistory.upload_id.in_(artist_upload_ids)
            ).all()}
            if my_listeners or artist_listeners:
                shared = len(my_listeners & artist_listeners)
                total_unique = len(my_listeners | artist_listeners)
                overlap_score = round((shared / total_unique) * 100, 1) if total_unique > 0 else 0.0

        follower_count = db.query(func.count(Follow.id)).filter(Follow.following_id == artist.id).scalar() or 0

        suggestions.append({
            "user_id": artist.id,
            "username": artist.username,
            "display_name": artist.display_name or artist.username,
            "avatar_url": artist.avatar_url,
            "genres": list(artist_genres)[:5],
            "overlap_score": overlap_score,
            "follower_count": follower_count,
            "genre_overlap": genre_overlap,
        })

    # Sort by genre overlap then listener overlap
    suggestions.sort(key=lambda s: (s["genre_overlap"], s["overlap_score"]), reverse=True)
    return suggestions[:10]


@router.get("/collabs/active")
def get_active_collabs(db: Session = Depends(get_db), user=Depends(get_current_user)):
    accepted = db.query(CollabInvite).filter(
        ((CollabInvite.from_user_id == user.id) | (CollabInvite.to_user_id == user.id)),
        CollabInvite.status == "accepted"
    ).order_by(CollabInvite.updated_at.desc()).all()

    result = []
    for inv in accepted:
        other_id = inv.to_user_id if inv.from_user_id == user.id else inv.from_user_id
        other = db.query(User).filter(User.id == other_id).first()
        if other:
            result.append({
                "invite_id": inv.id,
                "user_id": other.id,
                "username": other.username,
                "display_name": other.display_name or other.username,
                "avatar_url": other.avatar_url,
                "message": inv.message,
                "accepted_at": inv.updated_at.isoformat() if inv.updated_at else None,
            })
    return result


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
