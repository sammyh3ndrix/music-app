"""Listening history endpoints — paginated timeline, stats, patterns."""
from fastapi import APIRouter, Depends, Query
from typing import Optional
import sqlite3
import os
import json
import time
import math
from datetime import datetime, timezone, timedelta

from app.auth import get_current_user
from app.models import User

router = APIRouter(prefix="/history", tags=["history"])

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))


def _conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    return c


# ── TASK 1: GET /history ──

@router.get("")
def get_history(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    artist: Optional[str] = None,
    genre: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    completed_only: Optional[bool] = None,
    search: Optional[str] = None,
    user: User = Depends(get_current_user),
):
    conn = _conn()
    offset = (page - 1) * limit
    week_ago = time.time() - 7 * 86400

    where = ["e.user_id = ?", "e.event_type IN ('play', 'skip')"]
    params: list = [user.id]

    if artist:
        where.append("(e.artist_id = ? OR json_extract(e.metadata, '$.artist') LIKE ?)")
        params.extend([artist, f"%{artist}%"])
    if genre:
        where.append("json_extract(e.metadata, '$.genre') LIKE ?")
        params.append(f"%{genre}%")
    if date_from:
        try:
            ts = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc).timestamp()
            where.append("e.timestamp >= ?")
            params.append(ts)
        except ValueError:
            pass
    if date_to:
        try:
            ts = datetime.fromisoformat(date_to).replace(tzinfo=timezone.utc).timestamp()
            where.append("e.timestamp <= ?")
            params.append(ts)
        except ValueError:
            pass
    if search:
        where.append("(json_extract(e.metadata, '$.track_title') LIKE ? OR json_extract(e.metadata, '$.artist') LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%"])

    where_clause = " AND ".join(where)

    # Count total
    total = conn.execute(f"SELECT COUNT(*) FROM user_events e WHERE {where_clause}", params).fetchone()[0]

    # Fetch rows
    rows = conn.execute(
        f"""SELECT e.* FROM user_events e
            WHERE {where_clause}
            ORDER BY e.timestamp DESC
            LIMIT ? OFFSET ?""",
        [*params, limit, offset],
    ).fetchall()

    items = []
    for r in rows:
        meta = json.loads(r["metadata"]) if r["metadata"] else {}
        duration_listened = meta.get("duration_listened", 0)
        track_duration = meta.get("track_duration", 0)
        completed = (duration_listened >= track_duration * 0.85) if track_duration > 0 else False
        skip_pct = round((duration_listened / track_duration) * 100, 1) if track_duration > 0 else 0

        if completed_only is True and not completed:
            continue
        if completed_only is False and completed:
            continue

        # play_count_week for this track
        tid = r["track_id"] or meta.get("track_title", "")
        play_count_week = conn.execute(
            "SELECT COUNT(*) FROM user_events WHERE user_id = ? AND event_type = 'play' AND (track_id = ? OR json_extract(metadata, '$.track_title') = ?) AND timestamp >= ?",
            (user.id, tid, meta.get("track_title", ""), week_ago),
        ).fetchone()[0]

        items.append({
            "id": r["id"],
            "track_title": meta.get("track_title", r["track_id"] or "Unknown"),
            "artist": meta.get("artist", r["artist_id"] or "Unknown"),
            "artwork": meta.get("artwork", ""),
            "played_at": r["timestamp"],
            "duration_listened": duration_listened,
            "track_duration": track_duration,
            "completed": completed,
            "skip_point_pct": skip_pct,
            "play_count_week": play_count_week,
            "spotify_id": meta.get("spotify_id", ""),
            "video_id": meta.get("video_id", r["track_id"] or ""),
            "genre": meta.get("genre", ""),
            "event_type": r["event_type"],
        })

    conn.close()
    pages = max(1, math.ceil(total / limit))
    return {"items": items, "total": total, "page": page, "pages": pages}


# ── TASK 2: GET /history/stats ──

@router.get("/stats")
def get_stats(
    period: str = Query("today", regex="^(today|week|month|all)$"),
    user: User = Depends(get_current_user),
):
    conn = _conn()
    now = time.time()
    if period == "today":
        start = now - 86400
    elif period == "week":
        start = now - 7 * 86400
    elif period == "month":
        start = now - 30 * 86400
    else:
        start = 0

    where = "user_id = ? AND event_type IN ('play', 'skip') AND timestamp >= ?"
    params = (user.id, start)

    rows = conn.execute(f"SELECT * FROM user_events WHERE {where} ORDER BY timestamp DESC", params).fetchall()

    tracks_played = 0
    total_seconds = 0
    artists = set()
    track_names = set()
    skips = 0
    completed = 0
    completion_pcts = []
    track_counts: dict[str, dict] = {}

    for r in rows:
        meta = json.loads(r["metadata"]) if r["metadata"] else {}
        dur_listened = meta.get("duration_listened", 0)
        track_dur = meta.get("track_duration", 0)
        title = meta.get("track_title", r["track_id"] or "")
        artist = meta.get("artist", r["artist_id"] or "")

        if r["event_type"] == "play":
            tracks_played += 1
        if r["event_type"] == "skip":
            skips += 1

        total_seconds += dur_listened
        if artist:
            artists.add(artist)
        if title:
            track_names.add(title)
            key = f"{title}::{artist}"
            if key not in track_counts:
                track_counts[key] = {"title": title, "artist": artist, "count": 0}
            track_counts[key]["count"] += 1

        if track_dur > 0:
            pct = min(dur_listened / track_dur, 1.0)
            completion_pcts.append(pct)
            if pct >= 0.85:
                completed += 1

    # Artist counts
    artist_counts: dict[str, int] = {}
    for r in rows:
        meta = json.loads(r["metadata"]) if r["metadata"] else {}
        a = meta.get("artist", r["artist_id"] or "")
        if a:
            artist_counts[a] = artist_counts.get(a, 0) + 1

    top_track = max(track_counts.values(), key=lambda x: x["count"]) if track_counts else None
    top_artist_entry = max(artist_counts.items(), key=lambda x: x[1]) if artist_counts else None

    conn.close()
    return {
        "tracks_played": tracks_played,
        "total_hours": round(total_seconds / 3600, 2),
        "unique_artists": len(artists),
        "unique_tracks": len(track_names),
        "top_track": {"title": top_track["title"], "artist": top_track["artist"], "count": top_track["count"]} if top_track else None,
        "top_artist": {"name": top_artist_entry[0], "count": top_artist_entry[1]} if top_artist_entry else None,
        "avg_completion_pct": round(sum(completion_pcts) / len(completion_pcts) * 100, 1) if completion_pcts else 0,
        "skips": skips,
        "completed_plays": completed,
    }


# ── TASK 3: GET /history/patterns ──

@router.get("/patterns")
def get_patterns(user: User = Depends(get_current_user)):
    conn = _conn()
    now = time.time()

    rows = conn.execute(
        "SELECT * FROM user_events WHERE user_id = ? AND event_type IN ('play', 'skip') ORDER BY timestamp DESC",
        (user.id,),
    ).fetchall()

    # Time of day buckets
    buckets: dict[str, list] = {"morning": [], "afternoon": [], "evening": [], "night": []}
    for r in rows:
        dt = datetime.fromtimestamp(r["timestamp"], tz=timezone.utc)
        h = dt.hour
        meta = json.loads(r["metadata"]) if r["metadata"] else {}
        genre = meta.get("genre", "")
        if 6 <= h < 12:
            buckets["morning"].append(genre)
        elif 12 <= h < 17:
            buckets["afternoon"].append(genre)
        elif 17 <= h < 22:
            buckets["evening"].append(genre)
        else:
            buckets["night"].append(genre)

    time_of_day = {}
    for bucket, genres in buckets.items():
        genre_counts: dict[str, int] = {}
        for g in genres:
            if g:
                genre_counts[g] = genre_counts.get(g, 0) + 1
        top_genre = max(genre_counts, key=genre_counts.get) if genre_counts else ""
        time_of_day[bucket] = {"count": len(genres), "top_genre": top_genre}

    # Listening streak
    day_set: set[str] = set()
    for r in rows:
        dt = datetime.fromtimestamp(r["timestamp"], tz=timezone.utc)
        day_set.add(dt.strftime("%Y-%m-%d"))

    today = datetime.now(timezone.utc).date()
    current_streak = 0
    d = today
    while d.isoformat() in day_set:
        current_streak += 1
        d -= timedelta(days=1)

    # Longest streak
    if day_set:
        sorted_days = sorted(day_set)
        longest = 1
        run = 1
        for i in range(1, len(sorted_days)):
            prev = datetime.strptime(sorted_days[i - 1], "%Y-%m-%d").date()
            curr = datetime.strptime(sorted_days[i], "%Y-%m-%d").date()
            if (curr - prev).days == 1:
                run += 1
                longest = max(longest, run)
            else:
                run = 1
    else:
        longest = 0

    last_listened = rows[0]["timestamp"] if rows else None

    # Last 14 days activity
    streak_dots = []
    for i in range(13, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        streak_dots.append({"date": d, "active": d in day_set})

    # On this day (same month-day in previous years)
    today_md = today.strftime("%m-%d")
    on_this_day = []
    for r in rows:
        dt = datetime.fromtimestamp(r["timestamp"], tz=timezone.utc)
        if dt.strftime("%m-%d") == today_md and dt.year != today.year:
            meta = json.loads(r["metadata"]) if r["metadata"] else {}
            on_this_day.append({
                "track_title": meta.get("track_title", r["track_id"] or ""),
                "artist": meta.get("artist", r["artist_id"] or ""),
                "artwork": meta.get("artwork", ""),
                "year": dt.year,
                "video_id": meta.get("video_id", r["track_id"] or ""),
            })

    # Most replayed
    track_play_counts: dict[str, dict] = {}
    for r in rows:
        if r["event_type"] != "play":
            continue
        meta = json.loads(r["metadata"]) if r["metadata"] else {}
        title = meta.get("track_title", r["track_id"] or "")
        artist = meta.get("artist", r["artist_id"] or "")
        key = f"{title}::{artist}"
        if key not in track_play_counts:
            track_play_counts[key] = {"track_title": title, "artist": artist, "artwork": meta.get("artwork", ""), "video_id": meta.get("video_id", ""), "count": 0}
        track_play_counts[key]["count"] += 1

    most_replayed = sorted(track_play_counts.values(), key=lambda x: x["count"], reverse=True)[:10]

    # Session grouping (30-min gap)
    sessions: list[dict] = []
    if rows:
        sorted_rows = sorted(rows, key=lambda r: r["timestamp"])
        session_tracks: list[dict] = []
        session_start = sorted_rows[0]["timestamp"]

        for r in sorted_rows:
            meta = json.loads(r["metadata"]) if r["metadata"] else {}
            track_info = {
                "track_title": meta.get("track_title", r["track_id"] or ""),
                "artist": meta.get("artist", r["artist_id"] or ""),
                "artwork": meta.get("artwork", ""),
                "video_id": meta.get("video_id", ""),
                "genre": meta.get("genre", ""),
            }
            if session_tracks and (r["timestamp"] - sorted_rows[sorted_rows.index(r) - 1 if sorted_rows.index(r) > 0 else 0]["timestamp"]) > 1800:
                sessions.append({
                    "start_time": session_start,
                    "end_time": session_tracks[-1].get("_ts", session_start),
                    "track_count": len(session_tracks),
                    "tracks": [{"track_title": t["track_title"], "artist": t["artist"], "artwork": t["artwork"], "video_id": t["video_id"], "genre": t["genre"]} for t in session_tracks],
                })
                session_tracks = []
                session_start = r["timestamp"]
            track_info["_ts"] = r["timestamp"]
            session_tracks.append(track_info)

        if session_tracks:
            sessions.append({
                "start_time": session_start,
                "end_time": session_tracks[-1].get("_ts", session_start),
                "track_count": len(session_tracks),
                "tracks": [{"track_title": t["track_title"], "artist": t["artist"], "artwork": t["artwork"], "video_id": t["video_id"], "genre": t["genre"]} for t in session_tracks],
            })
        sessions.reverse()  # newest first

    conn.close()
    return {
        "time_of_day": time_of_day,
        "listening_streak": {
            "current_days": current_streak,
            "longest_days": longest,
            "last_listened": last_listened,
            "dots": streak_dots,
        },
        "on_this_day": on_this_day,
        "most_replayed": most_replayed,
        "session_groups": sessions[:20],
    }


# ── TASK 4: POST /history/events ──

from pydantic import BaseModel
from typing import Optional as Opt


class HistoryEventBody(BaseModel):
    event_type: str
    track_id: Optional[str] = None
    track_title: Optional[str] = None
    artist: Optional[str] = None
    artwork: Optional[str] = None
    duration_listened: Optional[float] = None
    track_duration: Optional[float] = None
    spotify_id: Optional[str] = None
    video_id: Optional[str] = None
    genre: Optional[str] = None


@router.post("/events")
def record_history_event(body: HistoryEventBody, user: User = Depends(get_current_user)):
    valid = {"search", "play", "skip", "save", "like", "playlist_add", "profile_view"}
    if body.event_type not in valid:
        return {"error": f"Invalid event_type. Must be one of: {valid}"}

    meta = {
        "track_title": body.track_title,
        "artist": body.artist,
        "artwork": body.artwork,
        "duration_listened": body.duration_listened or 0,
        "track_duration": body.track_duration or 0,
        "spotify_id": body.spotify_id,
        "video_id": body.video_id,
        "genre": body.genre,
    }

    conn = _conn()
    conn.execute(
        "INSERT INTO user_events (user_id, event_type, track_id, artist_id, query, metadata, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (user.id, body.event_type, body.track_id or body.video_id, body.artist, None, json.dumps(meta), time.time()),
    )
    conn.commit()
    conn.close()
    return {"status": "recorded"}
