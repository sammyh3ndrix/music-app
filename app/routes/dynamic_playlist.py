"""Dynamic playlist generation from mood, genre, era, or free-text description.
Works without OpenAI — uses Spotify search + recommendations API directly."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional, List
import httpx
import os
import sqlite3
import time
import json

from app.database import get_db
from app.models import User
from app.auth import get_current_user

router = APIRouter(prefix="/playlists/dynamic", tags=["dynamic playlist"])

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))

MOOD_PARAMS = {
    "chill": {"target_energy": 0.3, "target_valence": 0.4, "target_danceability": 0.4},
    "hype": {"target_energy": 0.9, "target_valence": 0.7, "target_danceability": 0.8},
    "sad": {"target_energy": 0.2, "target_valence": 0.15, "target_danceability": 0.3},
    "happy": {"target_energy": 0.7, "target_valence": 0.85, "target_danceability": 0.7},
    "dark": {"target_energy": 0.5, "target_valence": 0.1, "target_danceability": 0.4},
    "energetic": {"target_energy": 0.85, "target_valence": 0.6, "target_danceability": 0.75},
    "romantic": {"target_energy": 0.35, "target_valence": 0.55, "target_danceability": 0.45},
    "aggressive": {"target_energy": 0.95, "target_valence": 0.2, "target_danceability": 0.5},
    "dreamy": {"target_energy": 0.25, "target_valence": 0.5, "target_danceability": 0.35},
    "nostalgic": {"target_energy": 0.4, "target_valence": 0.45, "target_danceability": 0.45},
    "party": {"target_energy": 0.85, "target_valence": 0.8, "target_danceability": 0.9},
    "focus": {"target_energy": 0.4, "target_valence": 0.3, "target_danceability": 0.3},
    "workout": {"target_energy": 0.9, "target_valence": 0.6, "target_danceability": 0.7},
    "late night": {"target_energy": 0.3, "target_valence": 0.3, "target_danceability": 0.4},
    "melancholic": {"target_energy": 0.25, "target_valence": 0.2, "target_danceability": 0.3},
}

GENRE_SEEDS = {
    "hip hop": "hip-hop", "rap": "hip-hop", "r&b": "r-n-b", "rnb": "r-n-b",
    "pop": "pop", "rock": "rock", "jazz": "jazz", "soul": "soul",
    "electronic": "electronic", "edm": "edm", "house": "house", "techno": "techno",
    "country": "country", "metal": "metal", "punk": "punk-rock", "indie": "indie",
    "alternative": "alternative", "classical": "classical", "blues": "blues",
    "reggae": "reggae", "latin": "latin", "funk": "funk", "disco": "disco",
    "ambient": "ambient", "folk": "folk", "gospel": "gospel",
    "trap": "hip-hop", "drill": "hip-hop", "lo-fi": "chill",
    "afrobeats": "afrobeat",
}


class DynamicPlaylistRequest(BaseModel):
    mood: Optional[str] = None
    genre: Optional[str] = None
    era: Optional[str] = None
    seed_artists: Optional[List[str]] = None
    seed_tracks: Optional[List[str]] = None
    track_count: int = 20
    description: Optional[str] = None


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_table():
    conn = _get_conn()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS generated_playlists (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            mood TEXT,
            genre TEXT,
            era TEXT,
            tracks TEXT NOT NULL,
            track_count INTEGER NOT NULL,
            created_at REAL NOT NULL
        )
    """)
    conn.commit()
    conn.close()


_ensure_table()


@router.post("/generate")
async def generate_dynamic_playlist(
    req: DynamicPlaylistRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    token = getattr(user, "spotify_access_token", None)
    if not token:
        raise HTTPException(status_code=400, detail="Connect Spotify to generate playlists")

    # Build recommendation params
    params: dict = {"limit": min(req.track_count, 50)}

    # Mood audio features
    if req.mood:
        mood_key = req.mood.lower().strip()
        mood_p = MOOD_PARAMS.get(mood_key, MOOD_PARAMS.get("chill"))
        if mood_p:
            params.update(mood_p)

    # Genre seed
    seed_genres = []
    if req.genre:
        genre_key = req.genre.lower().strip()
        seed = GENRE_SEEDS.get(genre_key, genre_key.replace(" ", "-"))
        seed_genres.append(seed)

    # Era / year targeting
    if req.era:
        era = req.era.strip()
        # Could use year-based filtering if needed

    # Seed artists — resolve to Spotify IDs
    seed_artist_ids = []
    if req.seed_artists:
        async with httpx.AsyncClient(timeout=10) as http:
            for artist_name in req.seed_artists[:2]:
                try:
                    resp = await http.get(
                        "https://api.spotify.com/v1/search",
                        headers={"Authorization": f"Bearer {token}"},
                        params={"q": artist_name, "type": "artist", "limit": 1},
                    )
                    if resp.status_code == 200:
                        items = resp.json().get("artists", {}).get("items", [])
                        if items:
                            seed_artist_ids.append(items[0]["id"])
                except:
                    pass

    # Seed tracks — resolve to Spotify IDs
    seed_track_ids = []
    if req.seed_tracks:
        async with httpx.AsyncClient(timeout=10) as http:
            for track_name in req.seed_tracks[:2]:
                try:
                    resp = await http.get(
                        "https://api.spotify.com/v1/search",
                        headers={"Authorization": f"Bearer {token}"},
                        params={"q": track_name, "type": "track", "limit": 1},
                    )
                    if resp.status_code == 200:
                        items = resp.json().get("tracks", {}).get("items", [])
                        if items:
                            seed_track_ids.append(items[0]["id"])
                except:
                    pass

    # Must have at least one seed
    if not seed_genres and not seed_artist_ids and not seed_track_ids:
        seed_genres = ["pop"]

    if seed_genres:
        params["seed_genres"] = ",".join(seed_genres[:2])
    if seed_artist_ids:
        params["seed_artists"] = ",".join(seed_artist_ids[:2])
    if seed_track_ids:
        params["seed_tracks"] = ",".join(seed_track_ids[:2])

    # Total seeds must be <= 5
    total_seeds = len(seed_genres) + len(seed_artist_ids) + len(seed_track_ids)
    if total_seeds > 5:
        # Trim
        if seed_genres:
            params["seed_genres"] = ",".join(seed_genres[:1])
        if seed_artist_ids:
            params["seed_artists"] = ",".join(seed_artist_ids[:2])
        if seed_track_ids:
            params["seed_tracks"] = ",".join(seed_track_ids[:2])

    # Fetch from Spotify recommendations
    tracks = []
    try:
        async with httpx.AsyncClient(timeout=15) as http:
            resp = await http.get(
                "https://api.spotify.com/v1/recommendations",
                headers={"Authorization": f"Bearer {token}"},
                params=params,
            )
            if resp.status_code == 200:
                for t in resp.json().get("tracks", []):
                    tracks.append({
                        "title": t["name"],
                        "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                        "spotify_id": t["id"],
                        "uri": t.get("uri"),
                        "preview_url": t.get("preview_url"),
                        "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
                        "duration_ms": t.get("duration_ms"),
                        "popularity": t.get("popularity"),
                    })
            else:
                print(f"[DYNAMIC PLAYLIST] Spotify error {resp.status_code}: {resp.text[:200]}")
    except Exception as e:
        print(f"[DYNAMIC PLAYLIST] Error: {e}")

    # Build name
    parts = []
    if req.mood:
        parts.append(req.mood.title())
    if req.genre:
        parts.append(req.genre.title())
    if req.era:
        parts.append(req.era)
    name = " ".join(parts) + " Mix" if parts else "Custom Mix"
    description = req.description or f"Generated playlist: {name}"

    # Save to DB
    conn = _get_conn()
    cur = conn.execute(
        "INSERT INTO generated_playlists (user_id, name, description, mood, genre, era, tracks, track_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (user.id, name, description, req.mood, req.genre, req.era, json.dumps(tracks), len(tracks), time.time()),
    )
    playlist_id = cur.lastrowid
    conn.commit()
    conn.close()

    total_ms = sum(t.get("duration_ms", 0) for t in tracks)
    return {
        "id": playlist_id,
        "name": name,
        "description": description,
        "mood": req.mood,
        "genre": req.genre,
        "era": req.era,
        "tracks": tracks,
        "track_count": len(tracks),
        "duration_minutes": round(total_ms / 60000, 1),
    }


@router.get("/history")
def playlist_history(
    limit: int = 20,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    rows = conn.execute(
        "SELECT id, name, description, mood, genre, era, track_count, created_at FROM generated_playlists WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
        (user.id, limit),
    ).fetchall()
    conn.close()
    return [
        {"id": r["id"], "name": r["name"], "description": r["description"],
         "mood": r["mood"], "genre": r["genre"], "era": r["era"],
         "track_count": r["track_count"], "created_at": r["created_at"]}
        for r in rows
    ]


@router.get("/{playlist_id}")
def get_generated_playlist(
    playlist_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM generated_playlists WHERE id = ? AND user_id = ?",
        (playlist_id, user.id),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {
        "id": row["id"], "name": row["name"], "description": row["description"],
        "mood": row["mood"], "genre": row["genre"], "era": row["era"],
        "tracks": json.loads(row["tracks"]), "track_count": row["track_count"],
        "created_at": row["created_at"],
    }
