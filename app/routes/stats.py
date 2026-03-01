from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models import User, Track, Like, ListenHistory, Upload
from app.auth import get_current_user
from collections import Counter
from datetime import datetime, timezone, timedelta
import httpx
import os

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "")

router = APIRouter(prefix="/stats", tags=["stats"])


# ─── Spotify Stats ───

def spotify_headers(user: User, db: Session | None = None):
    if not user.spotify_access_token:
        raise HTTPException(status_code=400, detail="Spotify not linked")

    # validate token quickly
    test = httpx.get("https://api.spotify.com/v1/me", headers={"Authorization": f"Bearer {user.spotify_access_token}"}, timeout=6)
    if test.status_code == 401 and user.spotify_refresh_token and db:
        try:
            token_resp = httpx.post(
                "https://accounts.spotify.com/api/token",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": user.spotify_refresh_token,
                    "client_id": SPOTIFY_CLIENT_ID,
                    "client_secret": SPOTIFY_CLIENT_SECRET,
                },
                timeout=10,
            )
            if token_resp.status_code == 200:
                payload = token_resp.json()
                user.spotify_access_token = payload.get("access_token")
                if payload.get("refresh_token"):
                    user.spotify_refresh_token = payload.get("refresh_token")
                if payload.get("expires_in"):
                    user.spotify_expires_at = datetime.now(timezone.utc) + timedelta(seconds=int(payload.get("expires_in")))
                db.commit()
            else:
                raise HTTPException(status_code=401, detail="Spotify token expired. Reconnect Spotify.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=401, detail="Spotify token refresh failed. Reconnect Spotify.")
    elif test.status_code == 401:
        raise HTTPException(status_code=401, detail="Spotify token expired. Reconnect Spotify.")

    return {"Authorization": f"Bearer {user.spotify_access_token}"}


@router.get("/spotify/profile")
def spotify_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get Spotify user profile info."""
    headers = spotify_headers(user, db)
    resp = httpx.get("https://api.spotify.com/v1/me", headers=headers)
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch Spotify profile")
    data = resp.json()
    return {
        "platform": "spotify",
        "display_name": data.get("display_name"),
        "email": data.get("email"),
        "followers": data.get("followers", {}).get("total"),
        "country": data.get("country"),
        "product": data.get("product"),  # free, premium, etc.
        "avatar": data["images"][0]["url"] if data.get("images") else None,
    }


@router.get("/spotify/top-artists")
def spotify_top_artists(
    time_range: str = Query("medium_term", pattern="^(short_term|medium_term|long_term)$"),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get top artists with genre breakdown."""
    headers = spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/me/top/artists?time_range={time_range}&limit={limit}",
        headers=headers,
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch top artists")

    data = resp.json()
    artists = []
    all_genres = []

    for i, item in enumerate(data.get("items", [])):
        genres = item.get("genres", [])
        all_genres.extend(genres)
        artists.append({
            "rank": i + 1,
            "name": item["name"],
            "id": item["id"],
            "popularity": item.get("popularity"),
            "followers": item.get("followers", {}).get("total"),
            "genres": genres,
            "image": item["images"][0]["url"] if item.get("images") else None,
            "spotify_url": item["external_urls"].get("spotify"),
        })

    # Genre distribution
    genre_counts = Counter(all_genres)
    genre_distribution = [
        {"genre": g, "count": c, "percentage": round(c / len(all_genres) * 100, 1) if all_genres else 0}
        for g, c in genre_counts.most_common(15)
    ]

    return {
        "platform": "spotify",
        "time_range": time_range,
        "artists": artists,
        "genre_distribution": genre_distribution,
        "total_genres_found": len(set(all_genres)),
    }


@router.get("/spotify/top-tracks")
def spotify_top_tracks(
    time_range: str = Query("medium_term", pattern="^(short_term|medium_term|long_term)$"),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get top tracks with analysis."""
    headers = spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/me/top/tracks?time_range={time_range}&limit={limit}",
        headers=headers,
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch top tracks")

    data = resp.json()
    tracks = []
    total_duration_ms = 0
    popularity_scores = []

    for i, item in enumerate(data.get("items", [])):
        dur = item.get("duration_ms", 0)
        total_duration_ms += dur
        pop = item.get("popularity", 0)
        popularity_scores.append(pop)

        tracks.append({
            "rank": i + 1,
            "title": item["name"],
            "artist": ", ".join(a["name"] for a in item.get("artists", [])),
            "album": item.get("album", {}).get("name"),
            "duration_ms": dur,
            "popularity": pop,
            "explicit": item.get("explicit"),
            "artwork": item.get("album", {}).get("images", [{}])[0].get("url"),
            "spotify_url": item["external_urls"].get("spotify"),
            "spotify_id": item["id"],
        })

    return {
        "platform": "spotify",
        "time_range": time_range,
        "tracks": tracks,
        "summary": {
            "total_tracks": len(tracks),
            "total_duration_ms": total_duration_ms,
            "total_duration_min": round(total_duration_ms / 60000, 1),
            "avg_popularity": round(sum(popularity_scores) / len(popularity_scores), 1) if popularity_scores else 0,
            "most_popular": max(tracks, key=lambda t: t["popularity"])["title"] if tracks else None,
            "least_popular": min(tracks, key=lambda t: t["popularity"])["title"] if tracks else None,
        },
    }


@router.get("/spotify/recently-played")
def spotify_recently_played(
    limit: int = Query(50, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get recently played with listening patterns."""
    headers = spotify_headers(user, db)
    resp = httpx.get(
        f"https://api.spotify.com/v1/me/player/recently-played?limit={limit}",
        headers=headers,
    )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch recent plays from Spotify")

    data = resp.json()
    items = data.get("items", [])
    tracks = []
    hour_distribution = [0] * 24
    artist_counts = Counter()

    for item in items:
        track = item.get("track", {})
        played_at = item.get("played_at", "")
        
        # Parse hour for listening pattern
        if played_at:
            try:
                dt = datetime.fromisoformat(played_at.replace("Z", "+00:00"))
                hour_distribution[dt.hour] += 1
            except:
                pass

        artist_name = ", ".join(a["name"] for a in track.get("artists", []))
        artist_counts[artist_name] += 1

        tracks.append({
            "title": track.get("name"),
            "artist": artist_name,
            "album": track.get("album", {}).get("name"),
            "played_at": played_at,
            "duration_ms": track.get("duration_ms"),
            "spotify_id": track.get("id"),
        })

    return {
        "platform": "spotify",
        "tracks": tracks,
        "patterns": {
            "hour_distribution": {f"{h:02d}:00": c for h, c in enumerate(hour_distribution) if c > 0},
            "peak_hour": f"{hour_distribution.index(max(hour_distribution)):02d}:00" if any(hour_distribution) else None,
            "top_artists_recent": [{"artist": a, "plays": c} for a, c in artist_counts.most_common(10)],
            "unique_tracks": len(set(t.get("spotify_id") for t in tracks if t.get("spotify_id"))),
            "unique_artists": len(artist_counts),
        },
    }


@router.get("/spotify/genre-progression")
def spotify_genre_progression(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Compare genre preferences across time ranges to show taste evolution."""
    headers = spotify_headers(user, db)
    progression = {}

    for time_range, label in [("short_term", "Last 4 Weeks"), ("medium_term", "Last 6 Months"), ("long_term", "All Time")]:
        resp = httpx.get(
            f"https://api.spotify.com/v1/me/top/artists?time_range={time_range}&limit=50",
            headers=headers,
        )
        if resp.status_code == 200:
            data = resp.json()
            all_genres = []
            for item in data.get("items", []):
                all_genres.extend(item.get("genres", []))
            
            genre_counts = Counter(all_genres)
            top_genres = [{"genre": g, "count": c} for g, c in genre_counts.most_common(10)]
            progression[time_range] = {
                "label": label,
                "top_genres": top_genres,
                "total_unique_genres": len(set(all_genres)),
            }

    return {
        "platform": "spotify",
        "genre_progression": progression,
        "insight": _generate_genre_insight(progression),
    }


def _generate_genre_insight(progression: dict) -> str:
    """Generate a human-readable insight about genre changes."""
    if "short_term" in progression and "long_term" in progression:
        recent = set(g["genre"] for g in progression["short_term"].get("top_genres", [])[:5])
        alltime = set(g["genre"] for g in progression["long_term"].get("top_genres", [])[:5])
        new_genres = recent - alltime
        if new_genres:
            return f"You've been exploring new genres recently: {', '.join(new_genres)}"
        return "Your taste has been consistent — you know what you like!"
    return "Not enough data to analyze genre progression."


# ─── Apple Music Stats (placeholder — requires MusicKit) ───

@router.get("/apple-music/profile")
def apple_music_profile(user: User = Depends(get_current_user)):
    """Apple Music stats — requires MusicKit integration."""
    return {
        "platform": "apple_music",
        "status": "not_linked",
        "message": "Apple Music integration coming soon. Requires MusicKit API setup.",
        "setup_url": "https://developer.apple.com/musickit/",
    }


# ─── SoundCloud Stats (placeholder) ───

@router.get("/soundcloud/profile")
def soundcloud_profile(user: User = Depends(get_current_user)):
    """SoundCloud stats — requires SoundCloud API integration."""
    return {
        "platform": "soundcloud",
        "status": "not_linked",
        "message": "SoundCloud integration coming soon.",
    }


# ─── Combined / Cross-Platform Dashboard ───

@router.get("/combined/overview")
def combined_overview(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Combined stats across all platforms + local data."""
    
    # Local DB stats
    total_likes = db.query(func.count(Like.id)).filter(Like.user_id == user.id).scalar()
    total_uploads = db.query(func.count(Upload.id)).filter(Upload.user_id == user.id).scalar()
    total_listens = db.query(func.count(ListenHistory.id)).filter(ListenHistory.user_id == user.id).scalar()
    
    analyzed_uploads = db.query(func.count(Upload.id)).filter(
        Upload.user_id == user.id, Upload.status == "done"
    ).scalar()

    # Saved tracks in DB
    total_saved_tracks = db.query(func.count(Track.id)).scalar()

    platforms = {
        "spotify": {
            "linked": user.spotify_linked,
            "endpoints": ["/stats/spotify/profile", "/stats/spotify/top-artists", "/stats/spotify/top-tracks",
                         "/stats/spotify/recently-played", "/stats/spotify/genre-progression"],
        },
        "apple_music": {"linked": False, "status": "coming_soon"},
        "soundcloud": {"linked": False, "status": "coming_soon"},
    }

    return {
        "user": {
            "username": user.username,
            "member_since": user.created_at.isoformat() if user.created_at else None,
            "onboarding_complete": user.onboarding_complete,
        },
        "local_stats": {
            "total_likes": total_likes,
            "total_uploads": total_uploads,
            "analyzed_uploads": analyzed_uploads,
            "total_listens": total_listens,
            "saved_tracks": total_saved_tracks,
        },
        "platforms": platforms,
    }


@router.get("/combined/taste-profile")
def combined_taste_profile(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Build a unified taste profile from all available data."""
    taste = {
        "top_genres": [],
        "avg_popularity_preference": None,
        "explicit_preference": None,
        "listening_patterns": {},
        "sources": [],
    }

    # From Spotify
    if user.spotify_linked:
        try:
            headers = spotify_headers(user, db)
            
            # Top artists for genres
            resp = httpx.get(
                "https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=50",
                headers=headers,
            )
            if resp.status_code == 200:
                all_genres = []
                for item in resp.json().get("items", []):
                    all_genres.extend(item.get("genres", []))
                genre_counts = Counter(all_genres)
                taste["top_genres"] = [{"genre": g, "count": c} for g, c in genre_counts.most_common(15)]
                taste["sources"].append("spotify_top_artists")

            # Top tracks for popularity/explicit preference
            resp = httpx.get(
                "https://api.spotify.com/v1/me/top/tracks?time_range=medium_term&limit=50",
                headers=headers,
            )
            if resp.status_code == 200:
                tracks = resp.json().get("items", [])
                if tracks:
                    pops = [t.get("popularity", 0) for t in tracks]
                    taste["avg_popularity_preference"] = round(sum(pops) / len(pops), 1)
                    explicit_count = sum(1 for t in tracks if t.get("explicit"))
                    taste["explicit_preference"] = round(explicit_count / len(tracks) * 100, 1)
                    taste["sources"].append("spotify_top_tracks")

            # Recent plays for time patterns
            resp = httpx.get(
                "https://api.spotify.com/v1/me/player/recently-played?limit=50",
                headers=headers,
            )
            if resp.status_code == 200:
                hours = [0] * 24
                for item in resp.json().get("items", []):
                    played_at = item.get("played_at", "")
                    if played_at:
                        try:
                            dt = datetime.fromisoformat(played_at.replace("Z", "+00:00"))
                            hours[dt.hour] += 1
                        except:
                            pass
                peak = hours.index(max(hours)) if any(hours) else None
                taste["listening_patterns"] = {
                    "peak_hour": f"{peak:02d}:00" if peak is not None else None,
                    "morning_listener": sum(hours[6:12]) > sum(hours[18:24]),
                    "night_owl": sum(hours[22:24]) + sum(hours[0:4]) > sum(hours[8:12]),
                }
                taste["sources"].append("spotify_recent_plays")
        except:
            pass

    # From local likes
    liked_tracks = db.query(Track).join(Like).filter(Like.user_id == user.id, Track.features.isnot(None)).all()
    if liked_tracks:
        local_genres = []
        for t in liked_tracks:
            if t.genres:
                local_genres.extend(t.genres)
        if local_genres and not taste["top_genres"]:
            genre_counts = Counter(local_genres)
            taste["top_genres"] = [{"genre": g, "count": c} for g, c in genre_counts.most_common(15)]
        taste["sources"].append("local_likes")

    return {
        "user": user.username,
        "taste_profile": taste,
        "summary": _generate_taste_summary(taste),
    }


def _generate_taste_summary(taste: dict) -> str:
    """Generate a human-readable taste summary."""
    parts = []
    if taste.get("top_genres"):
        top3 = [g["genre"] for g in taste["top_genres"][:3]]
        parts.append(f"Your top genres are {', '.join(top3)}")
    if taste.get("avg_popularity_preference") is not None:
        pop = taste["avg_popularity_preference"]
        if pop > 70:
            parts.append("You tend to listen to mainstream hits")
        elif pop > 40:
            parts.append("You have a balanced mix of popular and niche music")
        else:
            parts.append("You're into underground and lesser-known artists")
    if taste.get("listening_patterns", {}).get("night_owl"):
        parts.append("You're a night owl listener 🌙")
    elif taste.get("listening_patterns", {}).get("morning_listener"):
        parts.append("You're a morning listener ☀️")
    return ". ".join(parts) + "." if parts else "Not enough data yet to build your taste profile."
