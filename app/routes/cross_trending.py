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
_CACHE_TTL = 3600

def _get_cached(key: str):
    entry = _cache.get(key)
    if entry and time.time() - entry["ts"] < _CACHE_TTL:
        return entry["data"]
    return None

def _set_cached(key: str, data):
    _cache[key] = {"data": data, "ts": time.time()}

def _normalize(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


async def _fetch_spotify_trending():
    if not SPOTIFY_CLIENT_ID:
        return []
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            auth_resp = await client.post(
                "https://accounts.spotify.com/api/token",
                data={"grant_type": "client_credentials"},
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                auth=(SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET),
            )
            token = auth_resp.json().get("access_token")
            if not token:
                return []
            resp = await client.get(
                "https://api.spotify.com/v1/browse/new-releases?limit=20&country=US",
                headers={"Authorization": f"Bearer {token}"},
            )
            albums = resp.json().get("albums", {}).get("items", [])
            return [{
                "title": a.get("name"),
                "artist": ", ".join(x["name"] for x in a.get("artists", [])),
                "artwork": a.get("images", [{}])[0].get("url"),
                "platform": "spotify",
                "url": a.get("external_urls", {}).get("spotify"),
            } for a in albums[:15]]
    except Exception as e:
        print(f"[TRENDING] Spotify error: {e}")
        return []


async def _fetch_apple_trending():
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get("https://rss.applemarketingtools.com/api/v2/us/music/most-played/50/songs.json")
            results = resp.json().get("feed", {}).get("results", [])
            return [{
                "title": r.get("name"),
                "artist": r.get("artistName"),
                "artwork": r.get("artworkUrl100", "").replace("100x100", "300x300"),
                "platform": "apple_music",
                "url": r.get("url"),
                "genres": [g.get("name") for g in r.get("genres", [])],
            } for r in results[:20]]
    except Exception as e:
        print(f"[TRENDING] Apple Music error: {e}")
        return []


async def _fetch_youtube_trending():
    if not YOUTUBE_API_KEY:
        return []
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={"part": "snippet,statistics", "chart": "mostPopular", "videoCategoryId": "10", "regionCode": "US", "maxResults": 20, "key": YOUTUBE_API_KEY},
            )
            items = resp.json().get("items", [])
            return [{
                "title": it["snippet"]["title"],
                "artist": it["snippet"]["channelTitle"],
                "artwork": it["snippet"]["thumbnails"].get("high", {}).get("url"),
                "platform": "youtube",
                "url": f"https://youtube.com/watch?v={it['id']}",
                "views": int(it.get("statistics", {}).get("viewCount", 0)),
            } for it in items]
    except Exception as e:
        print(f"[TRENDING] YouTube error: {e}")
        return []


def _merge_and_score(spotify, apple, youtube):
    merged = {}
    def _add(track, weight):
        key = _normalize(track["title"] + track["artist"])
        if key not in merged:
            merged[key] = {"title": track["title"], "artist": track["artist"], "artwork": track.get("artwork"), "platforms": [], "heat_score": 0, "urls": {}, "genres": track.get("genres", [])}
        merged[key]["platforms"].append(track["platform"])
        merged[key]["heat_score"] += weight
        merged[key]["urls"][track["platform"]] = track.get("url")
        if track.get("artwork") and not merged[key]["artwork"]:
            merged[key]["artwork"] = track["artwork"]

    for t in spotify: _add(t, 30)
    for t in apple: _add(t, 35)
    for t in youtube: _add(t, 25)

    for v in merged.values():
        v["platform_count"] = len(set(v["platforms"]))
        v["heat_score"] += (v["platform_count"] - 1) * 20

    return sorted(merged.values(), key=lambda x: x["heat_score"], reverse=True)[:50]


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
        return {"source": "cache", "tracks": cached}

    spotify, apple, youtube = await asyncio.gather(
        _fetch_spotify_trending(), _fetch_apple_trending(), _fetch_youtube_trending(),
    )
    merged = _merge_and_score(spotify, apple, youtube)

    if genre:
        gl = genre.lower()
        merged = [t for t in merged if any(gl in g.lower() for g in t.get("genres", [])) or gl in t["title"].lower() or gl in t["artist"].lower()]

    _set_cached(cache_key, merged)
    return {"source": "live", "country": country, "tracks": merged, "sources": {"spotify": len(spotify), "apple_music": len(apple), "youtube": len(youtube)}}
