"""
Labs Scoring Engine v1
All 10 Labs features with concrete formulas using available data:
Spotify + YouTube + Deezer + Genius + internal user behavior
"""

from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from app.database import get_db
from app.models import User, Track, ListenHistory, Like, BreakoutSnapshot
from app.auth import get_current_user
import os
import math
import json as _json
import re
import asyncio
import httpx
from datetime import datetime, timedelta, timezone
from typing import Optional
from collections import Counter, defaultdict

router = APIRouter(prefix="/labs", tags=["labs engine"])

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
GENIUS_API_KEY = os.getenv("GENIUS_API_KEY", "")

# ─────────────────────────────────────────────
# SHARED HELPERS
# ─────────────────────────────────────────────

def _spotify_headers(user: User) -> dict:
    token = getattr(user, "spotify_token", None)
    if not token:
        return {}
    return {"Authorization": f"Bearer {token}"}


async def _spotify_get(user: User, path: str, params: dict | None = None) -> dict | None:
    headers = _spotify_headers(user)
    if not headers:
        return None
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(f"https://api.spotify.com/v1{path}", headers=headers, params=params or {})
            if r.status_code == 200:
                return r.json()
    except Exception:
        pass
    return None


async def _youtube_view_count(query: str) -> int:
    """Get approximate YouTube view count for a search query."""
    try:
        yt_key = os.getenv("YOUTUBE_API_KEY", "")
        if not yt_key:
            return 0
        async with httpx.AsyncClient(timeout=10) as client:
            sr = await client.get("https://www.googleapis.com/youtube/v3/search", params={
                "part": "snippet", "q": query, "type": "video", "maxResults": 1, "key": yt_key
            })
            items = sr.json().get("items", [])
            if not items:
                return 0
            vid = items[0]["id"]["videoId"]
            vr = await client.get("https://www.googleapis.com/youtube/v3/videos", params={
                "part": "statistics", "id": vid, "key": yt_key
            })
            stats = vr.json().get("items", [{}])[0].get("statistics", {})
            return int(stats.get("viewCount", 0))
    except Exception:
        return 0


async def _deezer_fans(artist_name: str) -> int:
    """Get Deezer fan count for an artist."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get("https://api.deezer.com/search/artist", params={"q": artist_name, "limit": 1})
            data = r.json().get("data", [])
            if data:
                return data[0].get("nb_fan", 0)
    except Exception:
        pass
    return 0


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    mag_a = math.sqrt(sum(x * x for x in a))
    mag_b = math.sqrt(sum(x * x for x in b))
    if mag_a == 0 or mag_b == 0:
        return 0.0
    return dot / (mag_a * mag_b)


def _jaccard(a: set, b: set) -> float:
    if not a and not b:
        return 0.0
    return len(a & b) / len(a | b)


def _clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


# ─────────────────────────────────────────────
# 1. SOUND DNA
# ─────────────────────────────────────────────

def _track_vector(features: dict) -> list[float]:
    """Extract 7-dim audio vector from Spotify features."""
    return [
        float(features.get("energy", 0)),
        float(features.get("valence", 0)),
        float(features.get("danceability", 0)),
        min(float(features.get("tempo", 0)) / 200.0, 1.0),
        float(features.get("acousticness", 0)),
        float(features.get("speechiness", 0)),
        float(features.get("instrumentalness", 0)),
    ]


@router.get("/sound-dna")
async def sound_dna(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Taste genome: 7-dim audio profile + genre distribution."""

    # Get user's top tracks from Spotify
    top_tracks = await _spotify_get(user, "/me/top/tracks", {"limit": 50, "time_range": "medium_term"})
    if not top_tracks or not top_tracks.get("items"):
        # Fallback to internal listen history
        history = db.query(ListenHistory).filter(ListenHistory.user_id == user.id).order_by(desc(ListenHistory.played_at)).limit(50).all()
        if not history:
            raise HTTPException(status_code=404, detail="Not enough listening data yet")
        # Build from internal data
        tracks_db = []
        for h in history:
            t = db.query(Track).filter(Track.id == h.track_id).first()
            if t:
                tracks_db.append(t)
        vectors = []
        for t in tracks_db:
            v = [
                float(getattr(t, "energy", 0) or 0),
                float(getattr(t, "valence", 0) or 0),
                float(getattr(t, "danceability", 0) or 0),
                min(float(getattr(t, "tempo", 0) or 0) / 200.0, 1.0),
                float(getattr(t, "acousticness", 0) or 0),
                float(getattr(t, "speechiness", 0) or 0),
                float(getattr(t, "instrumentalness", 0) or 0),
            ]
            vectors.append(v)
        if vectors:
            user_vector = [sum(d[i] for d in vectors) / len(vectors) for i in range(7)]
        else:
            user_vector = [0.0] * 7

        return {
            "user_vector": user_vector,
            "dimensions": ["energy", "valence", "danceability", "tempo", "acousticness", "speechiness", "instrumentalness"],
            "genre_distribution": {},
            "track_count": len(vectors),
            "taste_label": _taste_label(user_vector),
            "source": "internal",
        }

    # Get audio features for top tracks
    track_ids = [t["id"] for t in top_tracks["items"] if t.get("id")]
    features_data = await _spotify_get(user, "/audio-features", {"ids": ",".join(track_ids[:50])})
    features_list = (features_data or {}).get("audio_features", [])

    # Build weighted vectors
    vectors = []
    weights = []
    for i, feat in enumerate(features_list):
        if not feat:
            continue
        v = _track_vector(feat)
        # Weight: position matters (earlier = more listened)
        w = 1.0 - (i / len(features_list)) * 0.5
        vectors.append(v)
        weights.append(w)

    if not vectors:
        raise HTTPException(status_code=404, detail="No audio features available")

    total_w = sum(weights)
    user_vector = [sum(vectors[j][i] * weights[j] for j in range(len(vectors))) / total_w for i in range(7)]

    # Genre distribution from top artists
    top_artists = await _spotify_get(user, "/me/top/artists", {"limit": 50, "time_range": "medium_term"})
    genre_counts: Counter = Counter()
    if top_artists and top_artists.get("items"):
        for idx, artist in enumerate(top_artists["items"]):
            weight = 1.0 - (idx / len(top_artists["items"])) * 0.6
            for g in artist.get("genres", []):
                genre_counts[g] += weight

    total_genre = sum(genre_counts.values()) or 1
    genre_dist = {g: round(c / total_genre, 4) for g, c in genre_counts.most_common(15)}

    return {
        "user_vector": [round(x, 4) for x in user_vector],
        "dimensions": ["energy", "valence", "danceability", "tempo", "acousticness", "speechiness", "instrumentalness"],
        "genre_distribution": genre_dist,
        "top_genres": list(genre_dist.keys())[:5],
        "track_count": len(vectors),
        "taste_label": _taste_label(user_vector),
        "source": "spotify",
    }


def _taste_label(v: list[float]) -> str:
    """Generate a human-readable taste label from the 7-dim vector."""
    energy, valence, dance, tempo, acoustic, speech, instrumental = v
    labels = []
    if energy > 0.7:
        labels.append("high-energy")
    elif energy < 0.3:
        labels.append("chill")
    if valence > 0.6:
        labels.append("uplifting")
    elif valence < 0.35:
        labels.append("moody")
    if dance > 0.7:
        labels.append("groove-heavy")
    if acoustic > 0.5:
        labels.append("organic")
    if speech > 0.4:
        labels.append("vocal-forward")
    if instrumental > 0.4:
        labels.append("instrumental-leaning")
    return ", ".join(labels[:3]) if labels else "balanced"


# ─────────────────────────────────────────────
# 2. BREAKOUT DETECTOR (enhanced)
# ─────────────────────────────────────────────

@router.get("/breakout")
async def breakout_detector(
    limit: int = Query(20, ge=5, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Find artists about to blow up using velocity + cross-platform agreement."""

    # Get recent snapshots
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    current = db.query(BreakoutSnapshot).filter(
        BreakoutSnapshot.snapshot_date >= week_ago
    ).order_by(desc(BreakoutSnapshot.momentum_score)).limit(100).all()

    if not current:
        # Fallback: get any snapshots
        current = db.query(BreakoutSnapshot).order_by(desc(BreakoutSnapshot.momentum_score)).limit(50).all()

    results = []
    for snap in current:
        sp_velocity = (snap.popularity_delta_7d or 0) / max(snap.popularity or 1, 1)
        yt_velocity = 0.0
        if snap.youtube_recent_views and snap.youtube_recent_views > 0:
            yt_velocity = min(snap.youtube_recent_views / 100000, 1.0)

        # Cross-platform agreement
        velocities = [sp_velocity, yt_velocity]
        agreement = sum(1 for v in velocities if v > 0.02) / max(len(velocities), 1)

        # Size bonus (favor smaller artists)
        size_bonus = 1.0 - ((snap.popularity or 0) / 100) * 0.6

        score = _clamp((
            sp_velocity * 0.45
            + yt_velocity * 0.30
            + agreement * 0.25
        ) * size_bonus * 100 + (snap.momentum_score or 0) * 0.5)

        confidence = 0.67 if snap.youtube_recent_views else 0.33

        results.append({
            "artist": snap.name,
            "spotify_id": snap.spotify_id,
            "image": snap.image,
            "genres": snap.genres or [],
            "breakout_score": round(score, 1),
            "confidence": confidence,
            "popularity": snap.popularity,
            "followers": snap.followers,
            "sp_velocity": round(sp_velocity, 4),
            "yt_velocity": round(yt_velocity, 4),
            "agreement": round(agreement, 2),
            "size_bonus": round(size_bonus, 2),
            "popularity_delta_7d": snap.popularity_delta_7d,
            "platforms_rising": sum(1 for v in velocities if v > 0.02),
            "snapshot_date": snap.snapshot_date.isoformat() if snap.snapshot_date else None,
        })

    results.sort(key=lambda x: x["breakout_score"], reverse=True)
    return {"artists": results[:limit], "total_scanned": len(current), "formula": "v1"}


# ─────────────────────────────────────────────
# 3. SIGNAL FEED
# ─────────────────────────────────────────────

@router.get("/signal-feed")
async def signal_feed(
    limit: int = Query(20, ge=5, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tracks gaining momentum across platforms."""

    # Get user's recently played + trending from breakout snapshots
    top_tracks = await _spotify_get(user, "/me/top/tracks", {"limit": 50, "time_range": "short_term"})
    items = (top_tracks or {}).get("items", [])

    if not items:
        return {"tracks": [], "message": "Not enough data yet"}

    signals = []
    for track in items[:30]:
        name = track.get("name", "")
        artist = track.get("artists", [{}])[0].get("name", "")
        pop = track.get("popularity", 0)

        # Log-scaled volume base
        volume_base = math.log10(max(pop, 1)) / 2  # normalize 0-1ish

        # Momentum from popularity (higher pop = more momentum signal)
        momentum = pop / 100

        signal_score = _clamp((volume_base * 0.3 + momentum * 0.5 + (pop / 100) * 0.2) * 100)

        platforms = []
        if pop > 50:
            platforms.append("spotify")

        signals.append({
            "title": name,
            "artist": artist,
            "spotify_id": track.get("id"),
            "image": (track.get("album", {}).get("images") or [{}])[0].get("url"),
            "popularity": pop,
            "signal_score": round(signal_score, 1),
            "platforms": platforms,
            "heat": len(platforms),
        })

    signals.sort(key=lambda x: x["signal_score"], reverse=True)
    return {"tracks": signals[:limit], "source": "spotify_top_short_term"}


# ─────────────────────────────────────────────
# 4. BRIDGE MAP
# ─────────────────────────────────────────────

SCENES = {
    "rage_rap": {"rage rap", "plugg", "experimental hip hop", "phonk"},
    "underground_trap": {"underground hip hop", "trap", "dark trap", "memphis rap"},
    "melodic_rap": {"melodic rap", "pop rap", "hip pop", "canadian hip hop"},
    "drill": {"uk drill", "drill", "chicago drill", "brooklyn drill"},
    "rnb": {"r&b", "alternative r&b", "neo soul", "contemporary r&b"},
    "hyperpop": {"hyperpop", "glitchcore", "digicore"},
    "indie": {"indie rock", "indie pop", "bedroom pop", "dream pop"},
    "electronic": {"edm", "house", "techno", "dubstep", "drum and bass"},
    "latin": {"reggaeton", "latin trap", "latin pop", "urbano latino"},
    "afrobeats": {"afrobeats", "afropop", "amapiano", "afro dancehall"},
    "country": {"country", "country pop", "country rock", "bro-country"},
    "rock": {"rock", "alternative rock", "punk", "grunge", "emo"},
    "jazz": {"jazz", "jazz fusion", "smooth jazz", "acid jazz"},
    "classical": {"classical", "orchestral", "chamber music"},
    "soul_funk": {"soul", "funk", "disco", "motown"},
}


def _get_scenes(genres: list[str]) -> list[str]:
    artist_scenes = []
    genre_set = {g.lower() for g in genres}
    for scene, scene_genres in SCENES.items():
        if genre_set & scene_genres:
            artist_scenes.append(scene)
    return artist_scenes


@router.get("/bridge-map")
async def bridge_map(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Find artists connecting two different scenes."""

    top_artists = await _spotify_get(user, "/me/top/artists", {"limit": 50, "time_range": "medium_term"})
    if not top_artists or not top_artists.get("items"):
        return {"bridges": [], "message": "Not enough artist data"}

    bridges = []
    for artist in top_artists["items"]:
        genres = artist.get("genres", [])
        scenes = _get_scenes(genres)

        if len(scenes) >= 2:
            for i in range(len(scenes)):
                for j in range(i + 1, len(scenes)):
                    scene_a_genres = SCENES.get(scenes[i], set())
                    scene_b_genres = SCENES.get(scenes[j], set())
                    genre_distance = 1 - _jaccard(scene_a_genres, scene_b_genres)

                    bridge_strength = (artist.get("popularity", 0) / 100) * genre_distance

                    bridges.append({
                        "artist": artist.get("name"),
                        "spotify_id": artist.get("id"),
                        "image": (artist.get("images") or [{}])[0].get("url"),
                        "popularity": artist.get("popularity"),
                        "scene_a": scenes[i],
                        "scene_b": scenes[j],
                        "genres": genres,
                        "bridge_score": round(bridge_strength * 100, 1),
                        "genre_distance": round(genre_distance, 3),
                    })

    bridges.sort(key=lambda x: x["bridge_score"], reverse=True)

    # Deduplicate by artist (keep highest score)
    seen = set()
    unique = []
    for b in bridges:
        if b["artist"] not in seen:
            seen.add(b["artist"])
            unique.append(b)

    return {"bridges": unique[:20], "scenes_defined": list(SCENES.keys())}


# ─────────────────────────────────────────────
# 5. CONTRAST ENGINE
# ─────────────────────────────────────────────

@router.get("/contrast")
async def contrast_engine(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Find wildly different artist pairs the user listens to."""

    top_artists = await _spotify_get(user, "/me/top/artists", {"limit": 50, "time_range": "medium_term"})
    if not top_artists or not top_artists.get("items"):
        return {"pairs": [], "message": "Not enough data"}

    artists = top_artists["items"]
    pairs = []

    for i in range(len(artists)):
        for j in range(i + 1, len(artists)):
            a = artists[i]
            b = artists[j]
            genres_a = set(a.get("genres", []))
            genres_b = set(b.get("genres", []))

            if not genres_a or not genres_b:
                continue

            genre_diff = 1 - _jaccard(genres_a, genres_b)

            # Co-listen weight (both in top artists = strong signal)
            pos_a = i / len(artists)
            pos_b = j / len(artists)
            co_listen = 1.0 - abs(pos_a - pos_b)  # closer in ranking = stronger co-listen

            # Pop similarity
            pop_sim = 1 - abs((a.get("popularity", 0) - b.get("popularity", 0))) / 100

            if genre_diff > 0.5 and co_listen > 0.2:
                contrast_score = _clamp(genre_diff * 0.6 + co_listen * 0.25 + pop_sim * 0.15, 0, 1) * 100
                pairs.append({
                    "artist_a": {"name": a["name"], "id": a["id"], "image": (a.get("images") or [{}])[0].get("url"), "genres": list(genres_a)[:5], "popularity": a.get("popularity")},
                    "artist_b": {"name": b["name"], "id": b["id"], "image": (b.get("images") or [{}])[0].get("url"), "genres": list(genres_b)[:5], "popularity": b.get("popularity")},
                    "contrast_score": round(contrast_score, 1),
                    "genre_difference": round(genre_diff * 100, 1),
                    "co_listen_strength": round(co_listen * 100, 1),
                })

    pairs.sort(key=lambda x: x["contrast_score"], reverse=True)
    return {"pairs": pairs[:15]}


# ─────────────────────────────────────────────
# 6. OPPORTUNITY GAPS
# ─────────────────────────────────────────────

@router.get("/opportunity-gaps")
async def opportunity_gaps(
    limit: int = Query(15, ge=5, le=30),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Artists strong on one platform but sleeping on another."""

    top_artists = await _spotify_get(user, "/me/top/artists", {"limit": 30, "time_range": "medium_term"})
    if not top_artists or not top_artists.get("items"):
        return {"gaps": [], "message": "Not enough data"}

    gaps = []

    async def analyze_artist(artist: dict) -> dict | None:
        name = artist.get("name", "")
        sp_score = artist.get("popularity", 0)
        if sp_score < 15:
            return None  # too small for meaningful gap

        # YouTube
        yt_views = await _youtube_view_count(f"{name} official")
        yt_score = min(100, math.log10(max(yt_views, 1)) / 9 * 100) if yt_views > 0 else 0

        # Deezer
        dz = await _deezer_fans(name)
        dz_score = min(100, math.log10(max(dz, 1)) / 7 * 100) if dz > 0 else 0

        scores = {"spotify": sp_score, "youtube": round(yt_score, 1), "deezer": round(dz_score, 1)}
        available = {k: v for k, v in scores.items() if v > 0}

        if len(available) < 2:
            return None

        vals = list(available.values())
        gap_score = max(vals) - min(vals)
        strong = max(available, key=available.get)
        weak = min(available, key=available.get)

        return {
            "artist": name,
            "spotify_id": artist.get("id"),
            "image": (artist.get("images") or [{}])[0].get("url"),
            "scores": scores,
            "gap_score": round(gap_score, 1),
            "strong_platform": strong,
            "weak_platform": weak,
            "confidence": round(len(available) / 3, 2),
            "raw": {"youtube_views": yt_views, "deezer_fans": dz},
        }

    # Run in parallel batches (avoid rate limits)
    tasks = [analyze_artist(a) for a in top_artists["items"][:limit]]
    results = await asyncio.gather(*tasks)
    gaps = [r for r in results if r is not None]
    gaps.sort(key=lambda x: x["gap_score"], reverse=True)

    return {"gaps": gaps[:limit]}


# ─────────────────────────────────────────────
# 7. EMERGING NODES
# ─────────────────────────────────────────────

@router.get("/emerging-nodes")
async def emerging_nodes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Low-popularity artists gaining traction."""

    # Internal signals: most-played low-pop artists
    now = datetime.now(timezone.utc)
    month_ago = now - timedelta(days=30)

    history = db.query(
        Track.artist, func.count(ListenHistory.id).label("play_count")
    ).join(Track, Track.id == ListenHistory.track_id).filter(
        ListenHistory.user_id == user.id,
        ListenHistory.played_at >= month_ago,
    ).group_by(Track.artist).order_by(desc("play_count")).limit(50).all()

    # Likes per artist
    likes = db.query(
        Track.artist, func.count(Like.id).label("like_count")
    ).join(Track, Track.id == Like.track_id).filter(
        Like.user_id == user.id,
    ).group_by(Track.artist).all()
    like_map = {a: c for a, c in likes}

    # Get Spotify data for these artists
    emerging = []
    for artist_name, play_count in history:
        if not artist_name:
            continue

        # Search Spotify for this artist
        search = await _spotify_get(user, "/search", {"q": artist_name, "type": "artist", "limit": 1})
        items = (search or {}).get("artists", {}).get("items", [])
        if not items:
            continue

        sp = items[0]
        pop = sp.get("popularity", 0)

        if pop >= 45:
            continue  # not emerging

        like_count = like_map.get(artist_name, 0)
        recent_release = False  # Would need album check; skip for v1

        # Normalize internal signals
        max_plays = max(c for _, c in history) if history else 1
        internal_heat = (
            (play_count / max_plays) * 0.4
            + (min(like_count, 10) / 10) * 0.4
            + (0.2 if recent_release else 0)
        )

        sp_momentum = pop / 100  # approximation without historical data

        node_score = _clamp((
            sp_momentum * 0.35
            + internal_heat * 0.50
            + (0.15 if pop < 20 else 0.05)
        ) * 100)

        emerging.append({
            "artist": sp.get("name", artist_name),
            "spotify_id": sp.get("id"),
            "image": (sp.get("images") or [{}])[0].get("url"),
            "genres": sp.get("genres", []),
            "popularity": pop,
            "node_score": round(node_score, 1),
            "your_plays": play_count,
            "your_likes": like_count,
            "internal_heat": round(internal_heat, 3),
            "followers": sp.get("followers", {}).get("total", 0),
        })

    emerging.sort(key=lambda x: x["node_score"], reverse=True)
    return {"artists": emerging[:20], "source": "internal+spotify"}


# ─────────────────────────────────────────────
# 8. SCENE DRIFT
# ─────────────────────────────────────────────

@router.get("/scene-drift")
async def scene_drift(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """How the user's genre taste has shifted over time."""

    # Get top artists across different time ranges
    ranges = {
        "recent": "short_term",   # ~4 weeks
        "medium": "medium_term",  # ~6 months
        "long": "long_term",      # all time
    }

    period_genres: dict[str, Counter] = {}

    for label, time_range in ranges.items():
        artists = await _spotify_get(user, "/me/top/artists", {"limit": 50, "time_range": time_range})
        genre_counter: Counter = Counter()
        if artists and artists.get("items"):
            for idx, a in enumerate(artists["items"]):
                weight = 1.0 - (idx / len(artists["items"])) * 0.6
                for g in a.get("genres", []):
                    genre_counter[g] += weight

        total = sum(genre_counter.values()) or 1
        period_genres[label] = Counter({g: round(c / total, 4) for g, c in genre_counter.most_common(20)})

    # Compute drift scores
    def genre_vector(counter: Counter) -> dict:
        return dict(counter.most_common(20))

    recent_v = genre_vector(period_genres.get("recent", Counter()))
    long_v = genre_vector(period_genres.get("long", Counter()))

    all_genres = set(list(recent_v.keys()) + list(long_v.keys()))
    if not all_genres:
        return {"drift_score": 0, "periods": {}, "message": "Not enough history"}

    vec_r = [recent_v.get(g, 0) for g in sorted(all_genres)]
    vec_l = [long_v.get(g, 0) for g in sorted(all_genres)]

    cos_sim = _cosine_similarity(vec_r, vec_l)
    drift_score = round((1 - cos_sim) * 100, 1)

    # Growing and fading genres
    growing = []
    fading = []
    for g in all_genres:
        r = recent_v.get(g, 0)
        l = long_v.get(g, 0)
        delta = r - l
        if delta > 0.03:
            growing.append({"genre": g, "delta": round(delta, 4)})
        elif delta < -0.03:
            fading.append({"genre": g, "delta": round(delta, 4)})

    growing.sort(key=lambda x: x["delta"], reverse=True)
    fading.sort(key=lambda x: x["delta"])

    return {
        "drift_score": drift_score,
        "similarity": round(cos_sim, 4),
        "growing_genres": growing[:5],
        "fading_genres": fading[:5],
        "periods": {k: dict(v.most_common(10)) for k, v in period_genres.items()},
        "label": f"Your taste shifted {drift_score}% from your all-time baseline",
    }


# ─────────────────────────────────────────────
# 9. MUSIC CONSTELLATION
# ─────────────────────────────────────────────

@router.get("/constellation")
async def music_constellation(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Force-directed graph of user's artist universe."""

    top_artists = await _spotify_get(user, "/me/top/artists", {"limit": 30, "time_range": "medium_term"})
    if not top_artists or not top_artists.get("items"):
        return {"nodes": [], "edges": []}

    artists = top_artists["items"]
    artist_map = {a["id"]: a for a in artists}
    artist_ids = set(artist_map.keys())

    nodes = []
    edges = []

    # Genre color mapping
    genre_colors = {
        "rap": "#a855f7", "hip hop": "#a855f7", "trap": "#8b5cf6",
        "r&b": "#ec4899", "soul": "#ec4899",
        "pop": "#3b82f6", "indie": "#22c55e",
        "rock": "#ef4444", "electronic": "#06b6d4",
        "latin": "#f59e0b", "country": "#84cc16",
    }

    def get_color(genres: list[str]) -> str:
        for g in genres:
            g_lower = g.lower()
            for keyword, color in genre_colors.items():
                if keyword in g_lower:
                    return color
        return "#6b7280"

    for idx, a in enumerate(artists):
        listen_weight = 1.0 - (idx / len(artists)) * 0.7
        nodes.append({
            "id": a["id"],
            "name": a["name"],
            "image": (a.get("images") or [{}])[0].get("url"),
            "size": round(math.log(max(listen_weight * 100, 1)) * 10, 1),
            "color": get_color(a.get("genres", [])),
            "genres": a.get("genres", [])[:3],
            "popularity": a.get("popularity"),
            "listen_rank": idx + 1,
        })

    # Fetch related artists and build edges
    related_tasks = []
    for a in artists[:20]:  # limit API calls
        related_tasks.append(_spotify_get(user, f"/artists/{a['id']}/related-artists"))

    related_results = await asyncio.gather(*related_tasks)

    for idx, related_data in enumerate(related_results):
        if not related_data:
            continue
        src_id = artists[idx]["id"]
        src_genres = set(artists[idx].get("genres", []))

        for rel in (related_data.get("artists") or [])[:10]:
            tgt_id = rel.get("id", "")
            if tgt_id in artist_ids and tgt_id != src_id:
                tgt_genres = set(rel.get("genres", []))
                shared_genres = _jaccard(src_genres, tgt_genres)

                edge_weight = round(shared_genres * 0.6 + 0.4, 3)  # 0.4 base for being related

                # Avoid duplicate edges
                edge_key = tuple(sorted([src_id, tgt_id]))
                existing = any(tuple(sorted([e["source"], e["target"]])) == edge_key for e in edges)
                if not existing:
                    edges.append({
                        "source": src_id,
                        "target": tgt_id,
                        "weight": edge_weight,
                        "shared_genre_score": round(shared_genres, 3),
                    })

    return {
        "nodes": nodes,
        "edges": edges,
        "node_count": len(nodes),
        "edge_count": len(edges),
    }


# ─────────────────────────────────────────────
# 10. SAMPLE ORIGINS (enhanced)
# ─────────────────────────────────────────────

@router.get("/sample-origins")
async def sample_origins(
    track: str = Query(..., min_length=1),
    artist: str = Query("", min_length=0),
    user: User = Depends(get_current_user),
):
    """Trace sample lineage for a track."""

    results = {
        "track": track,
        "artist": artist,
        "samples_used": [],
        "sampled_by": [],
        "interpolations": [],
        "covers": [],
        "heritage_score": 0,
        "sources": [],
    }

    # WhoSampled
    try:
        slug_artist = re.sub(r"[^a-zA-Z0-9]+", "-", artist).strip("-")
        slug_track = re.sub(r"[^a-zA-Z0-9]+", "-", track).strip("-")
        url = f"https://www.whosampled.com/{slug_artist}/{slug_track}/"

        async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code == 200:
                html = resp.text
                contains = re.findall(
                    r'Contains samples? of.*?<span class="trackName">(.+?)</span>.*?by <span class="trackArtist">(.+?)</span>',
                    html, re.DOTALL
                )
                for t, a in contains[:10]:
                    results["samples_used"].append({"title": t.strip(), "artist": a.strip(), "source": "whosampled"})

                sampled = re.findall(
                    r'Was sampled in.*?<span class="trackName">(.+?)</span>.*?by <span class="trackArtist">(.+?)</span>',
                    html, re.DOTALL
                )
                for t, a in sampled[:10]:
                    results["sampled_by"].append({"title": t.strip(), "artist": a.strip(), "source": "whosampled"})

                results["sources"].append("whosampled")
    except Exception:
        pass

    # Genius
    if GENIUS_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.get("https://api.genius.com/search",
                    params={"q": f"{track} {artist}"},
                    headers={"Authorization": f"Bearer {GENIUS_API_KEY}"})
                hits = resp.json().get("response", {}).get("hits", [])
                if hits:
                    song_id = hits[0]["result"]["id"]
                    song_resp = await client.get(f"https://api.genius.com/songs/{song_id}",
                        headers={"Authorization": f"Bearer {GENIUS_API_KEY}"})
                    song = song_resp.json().get("response", {}).get("song", {})

                    for rel in song.get("song_relationships", []):
                        rel_type = rel.get("relationship_type", "")
                        for s in rel.get("songs", []):
                            entry = {
                                "title": s.get("title"),
                                "artist": s.get("primary_artist", {}).get("name"),
                                "source": "genius",
                                "url": s.get("url"),
                            }
                            if "sample" in rel_type:
                                results["samples_used"].append(entry)
                            elif "interpolat" in rel_type:
                                results["interpolations"].append(entry)
                            elif "cover" in rel_type:
                                results["covers"].append(entry)

                    results["sources"].append("genius")
        except Exception:
            pass

    # Deduplicate
    def _dedup(items: list[dict]) -> list[dict]:
        seen = set()
        out = []
        for item in items:
            key = f"{(item.get('title') or '').lower()}::{(item.get('artist') or '').lower()}"
            if key not in seen:
                seen.add(key)
                out.append(item)
        return out

    results["samples_used"] = _dedup(results["samples_used"])
    results["sampled_by"] = _dedup(results["sampled_by"])

    # Heritage score
    depth = len(results["samples_used"])
    breadth = len(results["sampled_by"])
    results["heritage_score"] = round(
        depth * 0.5 + breadth * 0.3 + len(results["interpolations"]) * 0.1 + len(results["covers"]) * 0.1, 1
    )
    results["lineage_depth"] = depth + breadth

    return results
