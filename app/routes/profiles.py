"""User profiles — public/private, follow system, streams, profile pictures."""

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func, and_
from datetime import datetime, timezone, timedelta
import os, uuid

from app.database import get_db
from app.models import User, Follow, Stream, Upload, Playlist, PlaylistItem
from app.auth import get_current_user

router = APIRouter(prefix="/profiles", tags=["profiles"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads", "avatars")
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _profile_response(user: User, db: Session, viewer_id: int = None):
    """Build a profile response dict."""
    follower_count = db.query(func.count(Follow.id)).filter(Follow.following_id == user.id).scalar() or 0
    following_count = db.query(func.count(Follow.id)).filter(Follow.follower_id == user.id).scalar() or 0
    upload_count = db.query(func.count(Upload.id)).filter(Upload.user_id == user.id).scalar() or 0

    # Monthly avg streams (last 3 months)
    three_months_ago = datetime.now(timezone.utc) - timedelta(days=90)
    total_streams = db.query(func.count(Stream.id)).filter(
        Stream.upload_id.in_(
            db.query(Upload.id).filter(Upload.user_id == user.id)
        ),
        Stream.counted == True,
        Stream.streamed_at >= three_months_ago,
    ).scalar() or 0
    avg_monthly_streams = round(total_streams / 3)

    is_following = False
    if viewer_id and viewer_id != user.id:
        is_following = db.query(Follow).filter(
            Follow.follower_id == viewer_id,
            Follow.following_id == user.id,
        ).first() is not None

    public_playlists_rows = db.query(Playlist).filter(Playlist.user_id == user.id, Playlist.is_public == True).order_by(Playlist.created_at.desc()).limit(6).all()
    public_playlists = []
    for p in public_playlists_rows:
        count = db.query(func.count(PlaylistItem.id)).filter(PlaylistItem.playlist_id == p.id).scalar() or 0
        public_playlists.append({
            "id": p.id,
            "name": p.name,
            "cover_image": p.cover_image,
            "track_count": count,
            "is_public": bool(p.is_public),
        })

    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name or user.username,
        "bio": user.bio,
        "profile_picture": user.profile_picture or user.avatar_url,
        "is_public": user.is_public,
        "is_artist": user.is_artist,
        "artist_verified": user.artist_verified,
        "website_url": user.website_url,
        "instagram_handle": user.instagram_handle,
        "twitter_handle": user.twitter_handle,
        "city": user.city,
        "state": user.state,
        "country": user.country,
        "follower_count": follower_count,
        "following_count": following_count,
        "upload_count": upload_count,
        "avg_monthly_streams": avg_monthly_streams,
        "is_following": is_following,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "listening_identity": user.listening_identity or {},
        "discovery_preferences": user.discovery_preferences or {},
        "privacy_settings": user.privacy_settings or {},
        "connected_apps": user.connected_apps or {},
        "artist_mode_settings": user.artist_mode_settings or {},
        "interface_settings": user.interface_settings or {},
        "public_playlists": public_playlists,
    }


# --- Get own profile ---
@router.get("/me")
def get_my_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _profile_response(user, db, viewer_id=user.id)


# --- Update profile ---
@router.patch("/me")
def update_profile(
    updates: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    allowed = {"display_name", "bio", "is_public", "is_artist", "website_url",
               "instagram_handle", "twitter_handle", "city", "state", "country",
               "listening_identity", "discovery_preferences", "privacy_settings",
               "connected_apps", "artist_mode_settings", "interface_settings"}
    for key, val in updates.items():
        if key in allowed:
            setattr(user, key, val)
    db.commit()
    db.refresh(user)
    return _profile_response(user, db, viewer_id=user.id)


# --- Upload profile picture ---
@router.post("/me/picture")
async def upload_profile_picture(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    # Max 5MB
    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 5MB")

    ext = file.filename.split(".")[-1] if "." in (file.filename or "") else "jpg"
    filename = f"{user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)

    with open(filepath, "wb") as f:
        f.write(contents)

    user.profile_picture = f"/uploads/avatars/{filename}"
    db.commit()

    return {"profile_picture": user.profile_picture}


# --- Get public profile by username ---
@router.get("/user/{username}")
def get_user_profile(
    username: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.username == username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    # Private profiles only visible to self
    if not target.is_public and target.id != user.id:
        return {
            "id": target.id,
            "username": target.username,
            "display_name": target.display_name or target.username,
            "profile_picture": target.profile_picture or target.avatar_url,
            "is_public": False,
            "is_artist": target.is_artist,
            "message": "This profile is private",
        }

    return _profile_response(target, db, viewer_id=user.id)


# --- Search discoverable profiles ---
@router.get("/search")
def search_profiles(
    q: str = Query(..., min_length=1),
    artists_only: bool = Query(False),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(User).filter(User.is_public == True)

    if artists_only:
        query = query.filter(User.is_artist == True)

    query = query.filter(
        (User.username.ilike(f"%{q}%")) |
        (User.display_name.ilike(f"%{q}%"))
    )

    users = query.limit(limit).all()
    return {"results": [_profile_response(u, db, viewer_id=user.id) for u in users]}


# --- Follow / Unfollow ---
@router.post("/follow/{user_id}")
def follow_user(
    user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(Follow).filter(
        Follow.follower_id == user.id,
        Follow.following_id == user_id,
    ).first()

    if existing:
        raise HTTPException(status_code=400, detail="Already following")

    follow = Follow(follower_id=user.id, following_id=user_id)
    db.add(follow)
    db.commit()

    return {"status": "following", "following_id": user_id}


@router.delete("/follow/{user_id}")
def unfollow_user(
    user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    follow = db.query(Follow).filter(
        Follow.follower_id == user.id,
        Follow.following_id == user_id,
    ).first()

    if not follow:
        raise HTTPException(status_code=400, detail="Not following this user")

    db.delete(follow)
    db.commit()

    return {"status": "unfollowed", "following_id": user_id}


# --- Get followers / following lists ---
@router.get("/user/{username}/followers")
def get_followers(
    username: str,
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.username == username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    follows = db.query(Follow).filter(Follow.following_id == target.id).order_by(Follow.created_at.desc()).limit(limit).all()
    follower_ids = [f.follower_id for f in follows]
    followers = db.query(User).filter(User.id.in_(follower_ids)).all()

    return {"followers": [_profile_response(u, db, viewer_id=user.id) for u in followers]}


@router.get("/user/{username}/following")
def get_following(
    username: str,
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.username == username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    follows = db.query(Follow).filter(Follow.follower_id == target.id).order_by(Follow.created_at.desc()).limit(limit).all()
    following_ids = [f.following_id for f in follows]
    users = db.query(User).filter(User.id.in_(following_ids)).all()

    return {"following": [_profile_response(u, db, viewer_id=user.id) for u in users]}


# --- Record a stream (call when user listens 66%+) ---
@router.post("/stream")
def record_stream(
    data: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    upload_id = data.get("upload_id")
    duration_listened = data.get("duration_listened", 0)

    if not upload_id:
        raise HTTPException(status_code=400, detail="upload_id required")

    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")

    # Check 66% threshold
    total_duration = upload.duration_sec or 0
    if total_duration <= 0:
        raise HTTPException(status_code=400, detail="Track has no duration info")

    threshold_met = (duration_listened / total_duration) >= 0.66

    stream = Stream(
        user_id=user.id,
        upload_id=upload_id,
        duration_listened=duration_listened,
        counted=threshold_met,
    )
    db.add(stream)

    # Update play count on upload if threshold met
    if threshold_met:
        upload.play_count = (upload.play_count or 0) + 1

    db.commit()

    return {
        "stream_counted": threshold_met,
        "percentage_listened": round((duration_listened / total_duration) * 100, 1),
        "threshold": 66,
    }


# --- Get stream stats for an artist ---
@router.get("/user/{username}/streams")
def get_stream_stats(
    username: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.username == username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if not target.is_public and target.id != user.id:
        raise HTTPException(status_code=403, detail="Profile is private")

    # Total streams
    total = db.query(func.count(Stream.id)).filter(
        Stream.upload_id.in_(db.query(Upload.id).filter(Upload.user_id == target.id)),
        Stream.counted == True,
    ).scalar() or 0

    # Monthly breakdown (last 6 months)
    monthly = []
    for i in range(6):
        start = datetime.now(timezone.utc).replace(day=1) - timedelta(days=30 * i)
        start = start.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if i == 0:
            end = datetime.now(timezone.utc)
        else:
            end = start + timedelta(days=32)
            end = end.replace(day=1)

        count = db.query(func.count(Stream.id)).filter(
            Stream.upload_id.in_(db.query(Upload.id).filter(Upload.user_id == target.id)),
            Stream.counted == True,
            Stream.streamed_at >= start,
            Stream.streamed_at < end,
        ).scalar() or 0
        monthly.append({"month": start.strftime("%b %Y"), "streams": count})

    monthly.reverse()

    # Per-track breakdown
    uploads = db.query(Upload).filter(Upload.user_id == target.id).all()
    track_streams = []
    for up in uploads:
        count = db.query(func.count(Stream.id)).filter(
            Stream.upload_id == up.id, Stream.counted == True
        ).scalar() or 0
        track_streams.append({
            "upload_id": up.id,
            "title": up.title,
            "artist": up.artist,
            "streams": count,
            "artwork_url": up.artwork_url,
        })
    track_streams.sort(key=lambda x: x["streams"], reverse=True)

    return {
        "total_streams": total,
        "monthly": monthly,
        "tracks": track_streams,
    }
