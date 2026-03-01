from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
import os

router = APIRouter(prefix="/audio", tags=["audio fingerprint"])

AUDD_API_KEY = os.getenv("AUDD_API_KEY", "")

@router.post("/identify")
async def identify_audio(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Identify a song from audio (hum, sing, or play). Returns track info + analysis."""
    if not AUDD_API_KEY:
        raise HTTPException(status_code=503, detail="Audio identification not configured (AUDD_API_KEY missing)")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large (max 10MB)")

    print(f"[AUDIO ID] Identifying {len(content)} bytes from user {user.id}")

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.audd.io/",
                data={"api_token": AUDD_API_KEY, "return": "spotify,apple_music,deezer"},
                files={"file": (file.filename or "audio.wav", content, file.content_type or "audio/wav")},
            )
            data = resp.json()

        if data.get("status") == "error":
            raise HTTPException(status_code=502, detail=f"AudD error: {data.get('error', {}).get('error_message', 'Unknown')}")

        result = data.get("result")
        if not result:
            return {"identified": False, "message": "Could not identify this audio. Try a clearer recording."}

        track_info = {
            "identified": True,
            "title": result.get("title"),
            "artist": result.get("artist"),
            "album": result.get("album"),
            "release_date": result.get("release_date"),
            "spotify": result.get("spotify"),
            "apple_music": result.get("apple_music"),
            "deezer": result.get("deezer"),
            "song_link": result.get("song_link"),
            "timecode": result.get("timecode"),
        }

        spotify_data = result.get("spotify")
        if spotify_data:
            track_info["spotify_id"] = spotify_data.get("id")
            track_info["preview_url"] = spotify_data.get("preview_url")
            track_info["artwork_url"] = spotify_data.get("album", {}).get("images", [{}])[0].get("url")
            track_info["popularity"] = spotify_data.get("popularity")

        print(f"[AUDIO ID] Identified: {track_info['title']} by {track_info['artist']}")
        return track_info

    except httpx.HTTPError as e:
        print(f"[AUDIO ID] HTTP error: {e}")
        raise HTTPException(status_code=502, detail="Audio identification service unavailable")
