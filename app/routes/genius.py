"""Genius lyrics integration."""
from fastapi import APIRouter, Query
import requests as http_requests
import os

router = APIRouter(prefix="/genius", tags=["genius"])

_genius_token_cache = {"token": None, "expires": 0}

def _get_token():
    import time
    now = time.time()
    if _genius_token_cache["token"] and now < _genius_token_cache["expires"]:
        return _genius_token_cache["token"]
    cid = os.getenv("GENIUS_CLIENT_ID", "")
    cs = os.getenv("GENIUS_CLIENT_SECRET", "")
    if not cid or not cs:
        return ""
    try:
        r = http_requests.post("https://api.genius.com/oauth/token", data={
            "client_id": cid, "client_secret": cs, "grant_type": "client_credentials",
        }, timeout=10)
        if r.status_code == 200:
            token = r.json().get("access_token", "")
            _genius_token_cache["token"] = token
            _genius_token_cache["expires"] = now + 3500  # ~1hr
            return token
    except:
        pass
    return ""

@router.get("/search")
async def genius_search(q: str = Query(..., min_length=1)):
    token = _get_token()
    if not token:
        return {"hits": [], "error": "GENIUS_CLIENT_SECRET not configured"}
    try:
        r = http_requests.get("https://api.genius.com/search", params={"q": q},
            headers={"Authorization": f"Bearer {token}"}, timeout=10)
        data = r.json()
        hits = []
        for h in (data.get("response", {}).get("hits", []))[:8]:
            song = h.get("result", {})
            hits.append({
                "id": song.get("id"), "title": song.get("title"),
                "artist": song.get("primary_artist", {}).get("name"),
                "url": song.get("url"),
                "thumbnail": song.get("song_art_image_thumbnail_url"),
            })
        return {"hits": hits, "query": q}
    except Exception as e:
        return {"hits": [], "error": str(e)}

@router.get("/lyrics/{song_id}")
async def genius_lyrics(song_id: int):
    token = _get_token()
    if not token:
        return {"error": "GENIUS_CLIENT_SECRET not configured"}
    try:
        r = http_requests.get(f"https://api.genius.com/songs/{song_id}",
            headers={"Authorization": f"Bearer {token}"}, timeout=10)
        data = r.json().get("response", {}).get("song", {})
        title = data.get("title", "")
        artist = data.get("primary_artist", {}).get("name", "")
        lyrics_text = ""
        if title and artist:
            try:
                lr = http_requests.get(f"https://api.lyrics.ovh/v1/{artist}/{title}", timeout=8)
                if lr.status_code == 200:
                    lyrics_text = lr.json().get("lyrics", "")
            except: pass
        return {
            "title": title, "artist": artist, "url": data.get("url"),
            "thumbnail": data.get("song_art_image_url"),
            "album": data.get("album", {}).get("name") if data.get("album") else None,
            "release_date": data.get("release_date_for_display"),
            "lyrics": lyrics_text, "genius_url": data.get("url"),
        }
    except Exception as e:
        return {"error": str(e)}
