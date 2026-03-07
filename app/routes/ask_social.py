"""Social graph — activity feed, friend recommendations, taste similarity.

Follow/unfollow endpoints live in profiles.py. This module adds:
- Activity feed (what users you follow are listening to)
- Friend recommendations based on shared taste
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
import sqlite3
import os
import time
import json

from app.database import get_db
from app.auth import get_current_user
from app.models import User, Follow

router = APIRouter(prefix="/social", tags=["social"])

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


@router.get("/feed")
def activity_feed(
    limit: int = 30,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Activity feed — recent events from users you follow."""
    # Get IDs of users we follow
    following_ids = [
        r[0] for r in db.query(Follow.following_id)
        .filter(Follow.follower_id == current_user.id)
        .all()
    ]
    if not following_ids:
        return {"feed": [], "message": "Follow some users to see their activity"}

    # Fetch recent events from user_events table
    conn = _get_conn()
    placeholders = ",".join("?" * len(following_ids))
    rows = conn.execute(f"""
        SELECT e.*, u.username, u.display_name
        FROM user_events e
        LEFT JOIN users u ON e.user_id = u.id
        WHERE e.user_id IN ({placeholders})
        ORDER BY e.timestamp DESC
        LIMIT ?
    """, (*following_ids, limit)).fetchall()
    conn.close()

    feed = []
    for r in rows:
        meta = {}
        try:
            meta = json.loads(r["metadata"]) if r["metadata"] else {}
        except:
            pass
        feed.append({
            "id": r["id"],
            "user_id": r["user_id"],
            "username": r["username"] if "username" in r.keys() else None,
            "display_name": r["display_name"] if "display_name" in r.keys() else None,
            "event_type": r["event_type"],
            "track_id": r["track_id"],
            "artist_id": r["artist_id"],
            "query": r["query"],
            "metadata": meta,
            "timestamp": r["timestamp"],
        })

    return {"feed": feed}


@router.get("/recommendations")
def friend_recommendations(
    limit: int = 10,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Recommend users to follow based on shared listening patterns."""
    # Get who we already follow
    following_ids = set(
        r[0] for r in db.query(Follow.following_id)
        .filter(Follow.follower_id == current_user.id)
        .all()
    )
    following_ids.add(current_user.id)  # exclude self

    conn = _get_conn()

    # Get current user's recent artists/tracks
    my_events = conn.execute(
        "SELECT DISTINCT track_id, artist_id FROM user_events WHERE user_id = ? AND timestamp > ? LIMIT 200",
        (current_user.id, time.time() - 30 * 86400),
    ).fetchall()

    my_tracks = set(r["track_id"] for r in my_events if r["track_id"])
    my_artists = set(r["artist_id"] for r in my_events if r["artist_id"])

    if not my_tracks and not my_artists:
        conn.close()
        return {"recommendations": [], "message": "Listen to more music to get friend recommendations"}

    # Find users who listen to similar tracks/artists
    all_items = list(my_tracks | my_artists)
    if not all_items:
        conn.close()
        return {"recommendations": []}

    placeholders = ",".join("?" * len(all_items))
    rows = conn.execute(f"""
        SELECT user_id, COUNT(DISTINCT COALESCE(track_id, artist_id)) as overlap
        FROM user_events
        WHERE (track_id IN ({placeholders}) OR artist_id IN ({placeholders}))
        AND timestamp > ?
        GROUP BY user_id
        ORDER BY overlap DESC
        LIMIT ?
    """, (*all_items, *all_items, time.time() - 30 * 86400, limit + len(following_ids))).fetchall()
    conn.close()

    recommendations = []
    for r in rows:
        uid = r["user_id"]
        if uid in following_ids:
            continue
        user = db.query(User).filter(User.id == uid).first()
        if not user:
            continue
        recommendations.append({
            "user_id": uid,
            "username": user.username,
            "display_name": getattr(user, "display_name", user.username),
            "overlap_score": r["overlap"],
            "reason": f"{r['overlap']} shared artists/tracks",
        })
        if len(recommendations) >= limit:
            break

    return {"recommendations": recommendations}


@router.get("/mutual/{user_id}")
def mutual_taste(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Show shared taste between current user and another user."""
    conn = _get_conn()
    cutoff = time.time() - 90 * 86400

    my_artists = set(
        r["artist_id"] for r in conn.execute(
            "SELECT DISTINCT artist_id FROM user_events WHERE user_id = ? AND artist_id IS NOT NULL AND timestamp > ?",
            (current_user.id, cutoff),
        ).fetchall()
    )
    their_artists = set(
        r["artist_id"] for r in conn.execute(
            "SELECT DISTINCT artist_id FROM user_events WHERE user_id = ? AND artist_id IS NOT NULL AND timestamp > ?",
            (user_id, cutoff),
        ).fetchall()
    )

    my_tracks = set(
        r["track_id"] for r in conn.execute(
            "SELECT DISTINCT track_id FROM user_events WHERE user_id = ? AND track_id IS NOT NULL AND timestamp > ?",
            (current_user.id, cutoff),
        ).fetchall()
    )
    their_tracks = set(
        r["track_id"] for r in conn.execute(
            "SELECT DISTINCT track_id FROM user_events WHERE user_id = ? AND track_id IS NOT NULL AND timestamp > ?",
            (user_id, cutoff),
        ).fetchall()
    )
    conn.close()

    shared_artists = list(my_artists & their_artists)
    shared_tracks = list(my_tracks & their_tracks)

    # Compatibility score
    total_mine = len(my_artists) + len(my_tracks)
    total_shared = len(shared_artists) + len(shared_tracks)
    compatibility = round((total_shared / max(total_mine, 1)) * 100, 1)

    return {
        "shared_artists": shared_artists[:20],
        "shared_tracks": shared_tracks[:20],
        "shared_artist_count": len(shared_artists),
        "shared_track_count": len(shared_tracks),
        "compatibility_score": min(compatibility, 100),
    }
