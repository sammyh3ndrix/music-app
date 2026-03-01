"""Shazam-like song recognition via audio upload."""
from fastapi import APIRouter, UploadFile, File, HTTPException
import httpx
import base64
import os

router = APIRouter(prefix="/shazam", tags=["shazam"])

@router.post("/recognize")
async def recognize_audio(file: UploadFile = File(...)):
    """Recognize a song from an audio file using AudD API (free tier)."""
    AUDD_API_KEY = os.getenv("AUDD_API_KEY", "")
    
    audio_bytes = await file.read()
    if len(audio_bytes) > 5_000_000:
        raise HTTPException(status_code=400, detail="Audio file too large (max 5MB)")
    
    audio_b64 = base64.b64encode(audio_bytes).decode()
    
    # Try AudD API first
    if AUDD_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.post("https://api.audd.io/", data={
                    "api_token": AUDD_API_KEY,
                    "audio": audio_b64,
                    "return": "spotify,deezer,apple_music",
                })
                data = r.json()
                if data.get("status") == "success" and data.get("result"):
                    result = data["result"]
                    return {
                        "found": True,
                        "title": result.get("title"),
                        "artist": result.get("artist"),
                        "album": result.get("album"),
                        "release_date": result.get("release_date"),
                        "spotify": result.get("spotify"),
                        "deezer": result.get("deezer"),
                        "apple_music": result.get("apple_music"),
                        "preview_url": result.get("spotify", {}).get("preview_url") if result.get("spotify") else None,
                        "artwork": (result.get("spotify", {}).get("album", {}).get("images", [{}])[0].get("url")) if result.get("spotify") else None,
                    }
                return {"found": False, "message": "Could not identify the song"}
        except Exception as e:
            return {"found": False, "error": str(e)}
    
    # Fallback: use Shazam's public recognition endpoint
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                "https://shazam.p.rapidapi.com/songs/v2/detect",
                headers={
                    "X-RapidAPI-Key": os.getenv("RAPIDAPI_KEY", ""),
                    "X-RapidAPI-Host": "shazam.p.rapidapi.com",
                    "Content-Type": "text/plain",
                },
                content=audio_b64,
            )
            data = r.json()
            track = data.get("track", {})
            if track:
                return {
                    "found": True,
                    "title": track.get("title"),
                    "artist": track.get("subtitle"),
                    "artwork": track.get("images", {}).get("coverart"),
                    "shazam_url": track.get("url"),
                    "genre": track.get("genres", {}).get("primary"),
                }
            return {"found": False, "message": "Could not identify the song"}
    except Exception as e:
        return {"found": False, "error": str(e), "message": "No recognition API configured. Set AUDD_API_KEY or RAPIDAPI_KEY in .env"}


@router.get("/autocomplete")
async def autocomplete(term: str):
    """Typeahead suggestions via Shazam RapidAPI."""
    key = os.getenv("RAPIDAPI_KEY", "")
    if not key or not term or len(term.strip()) < 2:
        return {"suggestions": []}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(
                "https://shazam.p.rapidapi.com/v2/auto-complete",
                params={"term": term, "locale": "en-US"},
                headers={
                    "X-RapidAPI-Key": key,
                    "X-RapidAPI-Host": "shazam.p.rapidapi.com",
                },
            )
            data = r.json() if r.status_code == 200 else {}
            hints = data.get("hints", []) or []
            suggestions = []
            for h in hints[:8]:
                val = (h.get("term") or "").strip()
                if val:
                    suggestions.append(val)
            # unique preserve order
            out = []
            seen = set()
            for x in suggestions:
                k = x.lower()
                if k not in seen:
                    seen.add(k)
                    out.append(x)
            return {"suggestions": out}
    except Exception:
        return {"suggestions": []}
