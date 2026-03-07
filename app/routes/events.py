"""User behavior tracking and personalized recommendations."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
import sqlite3
import os
import json
import time

from app.database import get_db
from app.auth import get_current_user
from app.models import User

router = APIRouter(tags=["events"])

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_table():
    conn = _get_conn()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS user_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            event_type TEXT NOT NULL,
            track_id TEXT,
            artist_id TEXT,
            query TEXT,
            metadata TEXT,
            timestamp REAL NOT NULL
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_user_events_user ON user_events(user_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_user_events_type ON user_events(event_type)")
    conn.commit()
    conn.close()


_ensure_table()


class TrackEventRequest(BaseModel):
    event_type: str  # 'search', 'play', 'skip', 'save', 'like', 'playlist_add', 'profile_view'
    track_id: Optional[str] = None
    artist_id: Optional[str] = None
    query: Optional[str] = None
    metadata: Optional[dict] = None


@router.post("/events/track")
def track_event(body: TrackEventRequest, user: User = Depends(get_current_user)):
    """Record a user behavior event."""
    valid_types = {"search", "play", "skip", "save", "like", "playlist_add", "profile_view"}
    if body.event_type not in valid_types:
        return {"error": f"Invalid event_type. Must be one of: {valid_types}"}

    conn = _get_conn()
    conn.execute(
        "INSERT INTO user_events (user_id, event_type, track_id, artist_id, query, metadata, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (user.id, body.event_type, body.track_id, body.artist_id, body.query,
         json.dumps(body.metadata) if body.metadata else None, time.time())
    )
    conn.commit()
    conn.close()
    return {"status": "recorded"}


@router.get("/events/history")
def event_history(limit: int = 50, event_type: str = None, user: User = Depends(get_current_user)):
    """Get user's event history."""
    conn = _get_conn()
    if event_type:
        rows = conn.execute(
            "SELECT * FROM user_events WHERE user_id = ? AND event_type = ? ORDER BY timestamp DESC LIMIT ?",
            (user.id, event_type, limit)
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM user_events WHERE user_id = ? ORDER BY timestamp DESC LIMIT ?",
            (user.id, limit)
        ).fetchall()
    conn.close()

    return {"events": [dict(r) for r in rows]}


@router.get("/recommendations/personalized")
def personalized_recommendations(limit: int = 20, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Personalized recommendations based on user behavior (collaborative filtering lite).

    Finds tracks that users with similar play/save patterns enjoyed.
    """
    conn = _get_conn()

    # Get current user's liked/played track IDs
    user_tracks = conn.execute(
        "SELECT DISTINCT track_id FROM user_events WHERE user_id = ? AND event_type IN ('play', 'save', 'like') AND track_id IS NOT NULL",
        (user.id,)
    ).fetchall()
    user_track_ids = {r["track_id"] for r in user_tracks}

    if not user_track_ids:
        conn.close()
        return {"recommendations": [], "message": "Not enough listening history for personalized recommendations. Keep listening!"}

    # Find users who also played/saved these tracks (collaborative filtering)
    placeholders = ",".join("?" * len(user_track_ids))
    similar_users = conn.execute(
        f"""SELECT user_id, COUNT(DISTINCT track_id) as overlap
            FROM user_events
            WHERE event_type IN ('play', 'save', 'like')
            AND track_id IN ({placeholders})
            AND user_id != ?
            GROUP BY user_id
            HAVING overlap >= 2
            ORDER BY overlap DESC
            LIMIT 20""",
        (*user_track_ids, user.id)
    ).fetchall()

    similar_user_ids = [r["user_id"] for r in similar_users]

    if not similar_user_ids:
        # Fallback: just return most played tracks by any user
        popular = conn.execute(
            """SELECT track_id, COUNT(*) as cnt
               FROM user_events
               WHERE event_type IN ('play', 'save', 'like') AND track_id IS NOT NULL
               GROUP BY track_id ORDER BY cnt DESC LIMIT ?""",
            (limit,)
        ).fetchall()
        conn.close()

        from app.models import Track
        recs = []
        for r in popular:
            if r["track_id"] not in user_track_ids:
                track = db.query(Track).filter(Track.id == int(r["track_id"])).first() if r["track_id"].isdigit() else None
                if track:
                    recs.append({
                        "track_id": track.id, "title": track.title, "artist": track.artist,
                        "artwork_url": track.artwork_url, "popularity": track.popularity,
                        "reason": "Popular among all users",
                    })
        return {"recommendations": recs[:limit], "method": "popularity_fallback"}

    # Get tracks from similar users that current user hasn't heard
    su_placeholders = ",".join("?" * len(similar_user_ids))
    ut_placeholders = ",".join("?" * len(user_track_ids))
    recs_rows = conn.execute(
        f"""SELECT track_id, COUNT(*) as cnt
            FROM user_events
            WHERE user_id IN ({su_placeholders})
            AND event_type IN ('play', 'save', 'like')
            AND track_id IS NOT NULL
            AND track_id NOT IN ({ut_placeholders})
            GROUP BY track_id
            ORDER BY cnt DESC
            LIMIT ?""",
        (*similar_user_ids, *user_track_ids, limit)
    ).fetchall()
    conn.close()

    from app.models import Track
    recs = []
    for r in recs_rows:
        track = db.query(Track).filter(Track.id == int(r["track_id"])).first() if r["track_id"] and r["track_id"].isdigit() else None
        if track:
            recs.append({
                "track_id": track.id, "title": track.title, "artist": track.artist,
                "artwork_url": track.artwork_url, "popularity": track.popularity,
                "reason": f"Liked by {r['cnt']} users with similar taste",
            })

    return {"recommendations": recs, "method": "collaborative_filtering", "similar_users_found": len(similar_user_ids)}
