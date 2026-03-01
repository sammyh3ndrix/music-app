"""Lyrics fetcher with multi-source fallback (lyrics.ovh + Musixmatch RapidAPI)."""
from fastapi import APIRouter, Query
import requests as http_requests
import os

router = APIRouter(prefix="/lyrics", tags=["lyrics"])


def _clean(text):
    if not text:
        return None
    lines = [l.strip() for l in str(text).split("\n") if l.strip()]
    return "\n".join(lines) if lines else None


def _musixmatch_search(artist: str, title: str):
    key = os.getenv("RAPIDAPI_KEY", "")
    hosts = []
    env_host = os.getenv("MUSIXMATCH_RAPIDAPI_HOST", "").strip()
    if env_host:
        hosts.append(env_host)
    for h in ["musixmatch-lyrics-songs.p.rapidapi.com", "musixmatch.p.rapidapi.com"]:
        if h not in hosts:
            hosts.append(h)

    if not key:
        return None

    for host in hosts:
        headers = {
            "X-RapidAPI-Key": key,
            "X-RapidAPI-Host": host,
        }
        attempts = [
            (f"https://{host}/search", {"s": f"{title} {artist}"}),
            (f"https://{host}/search", {"q": f"{title} {artist}"}),
            (f"https://{host}/songs/search", {"q": f"{title} {artist}"}),
            (f"https://{host}/songs/search", {"title": title, "artist": artist}),
            (f"https://{host}/lyrics", {"title": title, "artist": artist}),
            (f"https://{host}/songs/lyrics", {"title": title, "artist": artist}),
            (f"https://{host}/get-lyrics", {"title": title, "artist": artist}),
        ]

        for url, params in attempts:
            try:
                r = http_requests.get(url, headers=headers, params=params, timeout=10)
                if r.status_code != 200:
                    continue
                data = r.json() if "application/json" in r.headers.get("content-type", "") else {}

                for k in ("lyrics", "text", "lyric", "lyrics_body"):
                    cleaned = _clean(data.get(k) if isinstance(data, dict) else None)
                    if cleaned:
                        return {"lyrics": cleaned, "source": "musixmatch", "found": True}

                candidates = []
                if isinstance(data, dict):
                    for key_name in ("result", "data", "track", "song", "items", "results", "tracks"):
                        v = data.get(key_name)
                        if isinstance(v, list):
                            candidates.extend(v)
                        elif isinstance(v, dict):
                            candidates.append(v)

                for item in candidates:
                    if not isinstance(item, dict):
                        continue
                    for k in ("lyrics", "text", "lyric", "lyrics_body"):
                        cleaned = _clean(item.get(k))
                        if cleaned:
                            return {"lyrics": cleaned, "source": "musixmatch", "found": True}
            except Exception:
                continue

    return None


@router.get("/search")
async def search_lyrics(artist: str = Query(...), title: str = Query(...)):
    """Fetch lyrics for a song."""
    try:
        r = http_requests.get(f"https://api.lyrics.ovh/v1/{artist}/{title}", timeout=8)
        if r.status_code == 200:
            lyrics = _clean(r.json().get("lyrics", ""))
            if lyrics:
                return {"lyrics": lyrics, "source": "lyrics.ovh", "found": True}
    except Exception:
        pass

    mx = _musixmatch_search(artist, title)
    if mx:
        return mx

    return {"lyrics": None, "found": False, "source": "none"}


@router.get("/ping")
async def lyrics_ping():
    """Debug provider availability (no secrets exposed)."""
    key_present = bool(os.getenv("RAPIDAPI_KEY", ""))
    env_host = os.getenv("MUSIXMATCH_RAPIDAPI_HOST", "").strip()
    hosts = []
    if env_host:
        hosts.append(env_host)
    for h in ["musixmatch-lyrics-songs.p.rapidapi.com", "musixmatch.p.rapidapi.com"]:
        if h not in hosts:
            hosts.append(h)
    return {
        "ok": True,
        "rapidapi_key_present": key_present,
        "musixmatch_hosts": hosts,
        "providers": ["lyrics.ovh", "musixmatch_rapidapi"],
    }
