from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
import os
import json as _json

router = APIRouter(prefix="/playlist", tags=["smart playlist"])

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


class PlaylistRequest(BaseModel):
    description: str
    duration_minutes: int = 30


@router.post("/generate")
async def generate_playlist(req: PlaylistRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="OpenAI not configured")

    print(f"[SMART PLAYLIST] '{req.description}' for {req.duration_minutes}min")

    try:
        from openai import OpenAI
        client = OpenAI(api_key=OPENAI_API_KEY)
        system = """You are a music curator AI. Given a playlist description and duration, create a track-by-track plan.
Return JSON with:
- "arc_description": brief narrative arc explanation
- "segments": list of 3-5 segments, each with:
  - "name": segment name (e.g. "Opening Chill", "Build", "Peak Energy", "Cool Down")
  - "duration_pct": percentage of total duration (must sum to 100)
  - "target_energy": 0.0-1.0
  - "target_valence": 0.0-1.0
  - "target_tempo": BPM like "80-100"
  - "target_danceability": 0.0-1.0
  - "seed_genres": list of 1-2 Spotify genre seeds
Return ONLY JSON."""

        resp = client.chat.completions.create(model="gpt-4o", max_tokens=800, temperature=0.4,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": f"Playlist: {req.description}\nDuration: {req.duration_minutes} minutes"}])
        text = resp.choices[0].message.content.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
        plan = _json.loads(text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to plan playlist: {str(e)}")

    token = getattr(user, "spotify_access_token", None)
    if not token:
        return {"plan": plan, "tracks": [], "message": "Connect Spotify for track recommendations"}

    all_tracks = []
    total_needed = max(5, int(req.duration_minutes / 3.5))

    try:
        async with httpx.AsyncClient(timeout=15) as http:
            for segment in plan.get("segments", []):
                n = max(2, int(total_needed * segment.get("duration_pct", 20) / 100))
                tempo = segment.get("target_tempo", "100-120")
                min_t = int(str(tempo).split("-")[0]) if "-" in str(tempo) else 100
                max_t = int(str(tempo).split("-")[1]) if "-" in str(tempo) else 140

                resp = await http.get("https://api.spotify.com/v1/recommendations",
                    headers={"Authorization": f"Bearer {token}"},
                    params={"limit": n, "target_energy": segment.get("target_energy", 0.5),
                            "target_valence": segment.get("target_valence", 0.5),
                            "target_danceability": segment.get("target_danceability", 0.5),
                            "min_tempo": min_t, "max_tempo": max_t,
                            "seed_genres": ",".join(segment.get("seed_genres", ["pop"])[:2])})
                if resp.status_code == 200:
                    for t in resp.json().get("tracks", []):
                        all_tracks.append({
                            "segment": segment.get("name"), "title": t["name"],
                            "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                            "spotify_id": t["id"], "preview_url": t.get("preview_url"),
                            "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
                            "duration_ms": t.get("duration_ms"),
                        })
    except Exception as e:
        print(f"[SMART PLAYLIST] Spotify error: {e}")

    total_ms = sum(t.get("duration_ms", 0) for t in all_tracks)
    return {"description": req.description, "target_duration_minutes": req.duration_minutes,
            "actual_duration_minutes": round(total_ms / 60000, 1), "arc": plan, "tracks": all_tracks, "track_count": len(all_tracks)}
