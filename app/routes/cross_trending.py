from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
import os
import time
import re
import asyncio

router = APIRouter(prefix="/trending", tags=["cross-platform trending"])

YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")
SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "")

_cache: dict[str, dict] = {}
_CACHE_TTL = 1800  # 30 min cache

def _get_cached(key: str):
    entry = _cache.get(key)
    if entry and time.time() - entry["ts"] < _CACHE_TTL:
        return entry["data"]
    return None

def _set_cached(key: str, data):
    _cache[key] = {"data": data, "ts": time.time()}

def _normalize(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def _canonical_platform(raw: str | None) -> str | None:
    v = (raw or "").strip().lower()
    if not v:
        return None
    if v in {"spotify", "sp", "spotify_music"}:
        return "spotify"
    if v in {"apple", "apple_music", "applemusic", "itunes"}:
        return "apple_music"
    if v in {"youtube", "youtube_music", "youtubemusic", "yt"}:
        return "youtube"
    return None


async def _get_spotify_token():
    """Get a client credentials token for Spotify API."""
    if not SPOTIFY_CLIENT_ID:
        return None
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(
            "https://accounts.spotify.com/api/token",
            data={"grant_type": "client_credentials"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            auth=(SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET),
        )
        return resp.json().get("access_token")


async def _fetch_spotify_trending():
    """Fetch Spotify featured playlists top tracks for real trending data."""
    try:
        token = await _get_spotify_token()
        if not token:
            return []
        async with httpx.AsyncClient(timeout=15) as client:
            # Get tracks from Today's Top Hits (37i9dQZF1DXcBWIGoYBM5M)
            # Fallback to Viral 50 if that fails
            playlist_ids = [
                "37i9dQZF1DXcBWIGoYBM5M",  # Today's Top Hits
                "37i9dQZF1DX0kbJZpiYdZl",  # Hot Hits USA
                "37i9dQZEVXbLRQDuF5jeBp",  # US Top 50
            ]
            all_tracks = []
            for pid in playlist_ids:
                try:
                    resp = await client.get(
                        f"https://api.spotify.com/v1/playlists/{pid}/tracks?limit=30",
                        headers={"Authorization": f"Bearer {token}"},
                    )
                    if resp.status_code == 200:
                        items = resp.json().get("items", [])
                        for i, item in enumerate(items):
                            t = item.get("track")
                            if not t or not t.get("name"):
                                continue
                            popularity = t.get("popularity", 50)
                            all_tracks.append({
                                "title": t["name"],
                                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
                                "platform": "spotify",
                                "url": t.get("external_urls", {}).get("spotify"),
                                "spotify_id": t.get("id"),
                                "album_name": t.get("album", {}).get("name"),
                                "album_id": t.get("album", {}).get("id"),
                                "popularity": popularity,
                                "chart_position": i + 1,
                                "preview_url": t.get("preview_url"),
                            })
                        break  # Got data from first successful playlist
                except Exception:
                    continue
            return all_tracks[:25]
    except Exception as e:
        print(f"[TRENDING] Spotify error: {e}")
        return []


async def _fetch_apple_trending():
    """Fetch Apple Music most-played songs."""
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
            resp = await client.get("https://rss.applemarketingtools.com/api/v2/us/music/most-played/50/songs.json")
            results = resp.json().get("feed", {}).get("results", [])
            return [{
                "title": r.get("name"),
                "artist": r.get("artistName"),
                "artwork": r.get("artworkUrl100", "").replace("100x100", "300x300"),
                "platform": "apple_music",
                "url": r.get("url"),
                "genres": [g.get("name") for g in r.get("genres", [])],
                "chart_position": i + 1,
            } for i, r in enumerate(results[:25])]
    except Exception as e:
        print(f"[TRENDING] Apple Music error: {e}")
        return []


async def _fetch_youtube_trending():
    """Fetch YouTube trending music videos with view counts."""
    if not YOUTUBE_API_KEY:
        return []
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={
                    "part": "snippet,statistics",
                    "chart": "mostPopular",
                    "videoCategoryId": "10",
                    "regionCode": "US",
                    "maxResults": 25,
                    "key": YOUTUBE_API_KEY,
                },
            )
            items = resp.json().get("items", [])
            return [{
                "title": _clean_yt_title(it["snippet"]["title"]),
                "artist": it["snippet"]["channelTitle"].replace(" - Topic", "").replace("VEVO", "").strip(),
                "artwork": it["snippet"]["thumbnails"].get("high", {}).get("url"),
                "platform": "youtube",
                "url": f"https://youtube.com/watch?v={it['id']}",
                "views": int(it.get("statistics", {}).get("viewCount", 0)),
                "chart_position": i + 1,
            } for i, it in enumerate(items)]
    except Exception as e:
        print(f"[TRENDING] YouTube error: {e}")
        return []


def _clean_yt_title(title: str) -> str:
    """Remove common YouTube title suffixes like (Official Video), [Lyrics], etc."""
    import re
    title = re.sub(r"\s*[\(\[](?:official|music|lyric|audio|video|visualizer|hd|4k|ft\.?|feat\.?).*?[\)\]]", "", title, flags=re.IGNORECASE)
    title = re.sub(r"\s*\|.*$", "", title)
    return title.strip()


def _merge_and_score(spotify, apple, youtube):
    """Merge tracks across platforms with intelligent matching and real scoring."""
    merged = {}

    def _key(title, artist):
        # Normalize for fuzzy matching
        t = _normalize(title)
        a = _normalize(artist.split(",")[0])  # Use first artist only
        return f"{t[:30]}:{a[:20]}"

    def _add(track, weight_base):
        platform = _canonical_platform(track.get("platform"))
        if not platform:
            return

        key = _key(track["title"], track["artist"])

        # Try fuzzy match against existing keys
        matched_key = None
        for existing_key in merged:
            if _fuzzy_match(key, existing_key):
                matched_key = existing_key
                break
        
        use_key = matched_key or key

        if use_key not in merged:
            merged[use_key] = {
                "title": track["title"],
                "artist": track["artist"],
                "artwork": track.get("artwork"),
                "platforms": [],
                "heat_score": 0,
                "urls": {},
                "genres": track.get("genres", []),
                "spotify_id": track.get("spotify_id"),
                "album_name": track.get("album_name"),
                "album_id": track.get("album_id"),
                "preview_url": track.get("preview_url"),
                "popularity": 0,
                "views": 0,
                "best_chart_pos": 999,
            }

        entry = merged[use_key]
        if platform not in entry["platforms"]:
            entry["platforms"].append(platform)

        # Real scoring based on chart position and popularity
        chart_pos = track.get("chart_position", 50)
        pos_score = max(0, 50 - chart_pos)  # Higher score for lower position (1st = 49pts)

        if platform == "spotify":
            pop = track.get("popularity", 50)
            entry["heat_score"] += pos_score + (pop * 0.5)  # Chart pos + Spotify popularity
            entry["popularity"] = max(entry["popularity"], pop)
            if track.get("spotify_id"):
                entry["spotify_id"] = track["spotify_id"]
            if track.get("album_name"):
                entry["album_name"] = track["album_name"]
            if track.get("album_id"):
                entry["album_id"] = track["album_id"]
            if track.get("preview_url"):
                entry["preview_url"] = track["preview_url"]
        elif platform == "apple_music":
            entry["heat_score"] += pos_score * 1.2  # Apple chart = strong signal
        elif platform == "youtube":
            views = track.get("views", 0)
            view_score = min(30, views / 1_000_000)  # Up to 30pts for 30M+ views
            entry["heat_score"] += pos_score + view_score
            entry["views"] = max(entry["views"], views)

        entry["best_chart_pos"] = min(entry["best_chart_pos"], chart_pos)
        entry["urls"][platform] = track.get("url")
        if track.get("artwork") and not entry["artwork"]:
            entry["artwork"] = track["artwork"]

    # Cross-platform bonus
    for t in spotify:
        _add(t, 1)
    for t in apple:
        _add(t, 1)
    for t in youtube:
        _add(t, 1)

    for v in merged.values():
        v["platform_count"] = len(set(v["platforms"]))
        # Big bonus for cross-platform presence
        if v["platform_count"] >= 3:
            v["heat_score"] *= 1.8
        elif v["platform_count"] >= 2:
            v["heat_score"] *= 1.4
        # Round the score
        v["heat_score"] = round(v["heat_score"])

    return sorted(merged.values(), key=lambda x: x["heat_score"], reverse=True)[:50]


def _fuzzy_match(key1: str, key2: str) -> bool:
    """Check if two normalized keys are likely the same track."""
    if key1 == key2:
        return True
    # Split into title:artist parts
    parts1 = key1.split(":")
    parts2 = key2.split(":")
    if len(parts1) != 2 or len(parts2) != 2:
        return False
    t1, a1 = parts1
    t2, a2 = parts2
    # Title must share a significant prefix and artist must match
    title_match = t1[:15] == t2[:15] and len(t1) > 3 and len(t2) > 3
    artist_match = a1[:10] == a2[:10] and len(a1) > 2 and len(a2) > 2
    return title_match and artist_match


@router.get("/unified")
async def unified_trending(
    country: str = Query("US", max_length=5),
    genre: str = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cache_key = f"trending:{country}:{genre or 'all'}"
    cached = _get_cached(cache_key)
    if cached:
        return cached

    spotify, apple, youtube = await asyncio.gather(
        _fetch_spotify_trending(), _fetch_apple_trending(), _fetch_youtube_trending(),
    )
    merged = _merge_and_score(spotify, apple, youtube)

    if genre:
        gl = genre.lower()
        merged = [t for t in merged if any(gl in g.lower() for g in t.get("genres", [])) or gl in t["title"].lower() or gl in t["artist"].lower()]

    result = {
        "source": "live",
        "country": country,
        "tracks": merged,
        "sources": {
            "spotify": len(spotify),
            "apple_music": len(apple),
            "youtube": len(youtube),
        },
    }
    _set_cached(cache_key, result)
    return result
