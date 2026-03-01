from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
from datetime import datetime

router = APIRouter(prefix="/recommendations", tags=["mood recommendations"])


def _infer_mood_context() -> dict:
    now = datetime.now()
    hour = now.hour
    is_weekend = now.weekday() >= 5

    if 5 <= hour < 9:
        return {"context": "Early Morning", "activity": "Waking up", "energy": 0.3, "valence": 0.5, "tempo_min": 70, "tempo_max": 110, "genres": ["chill", "acoustic", "indie"], "description": "Gentle morning vibes"}
    elif 9 <= hour < 12:
        return {"context": "Morning", "activity": "Focus" if not is_weekend else "Relaxed morning", "energy": 0.5 if not is_weekend else 0.35, "valence": 0.55, "tempo_min": 90, "tempo_max": 130, "genres": ["focus", "lo-fi"] if not is_weekend else ["indie", "soul"], "description": "Focused energy" if not is_weekend else "Easy weekend vibes"}
    elif 12 <= hour < 15:
        return {"context": "Afternoon", "activity": "Midday energy", "energy": 0.6, "valence": 0.6, "tempo_min": 100, "tempo_max": 140, "genres": ["pop", "hip-hop", "r-n-b"], "description": "Upbeat midday energy"}
    elif 15 <= hour < 18:
        return {"context": "Late Afternoon", "activity": "Workout / Commute", "energy": 0.75, "valence": 0.5, "tempo_min": 110, "tempo_max": 160, "genres": ["hip-hop", "rap", "workout"], "description": "High energy afternoon push"}
    elif 18 <= hour < 21:
        return {"context": "Evening", "activity": "Wind down", "energy": 0.45, "valence": 0.55, "tempo_min": 80, "tempo_max": 120, "genres": ["r-n-b", "soul", "neo-soul"], "description": "Smooth evening vibes"}
    elif 21 <= hour < 24:
        return {"context": "Night" + (" Out" if is_weekend else ""), "activity": "Party" if is_weekend else "Late night", "energy": 0.8 if is_weekend else 0.35, "valence": 0.7 if is_weekend else 0.3, "tempo_min": 120 if is_weekend else 60, "tempo_max": 160 if is_weekend else 100, "genres": ["dance", "house"] if is_weekend else ["ambient", "chill"], "description": "Party energy!" if is_weekend else "Late night deep cuts"}
    else:
        return {"context": "Late Night", "activity": "Deep listening", "energy": 0.2, "valence": 0.25, "tempo_min": 50, "tempo_max": 90, "genres": ["ambient", "chill", "downtempo"], "description": "Late night introspective vibes"}


@router.get("/mood")
async def mood_recommendations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get recommendations based on current time of day and mood context."""
    token = getattr(user, "spotify_access_token", None)
    mood = _infer_mood_context()

    if not token:
        return {"mood": mood, "tracks": [], "message": "Connect Spotify for personalized recommendations"}

    print(f"[MOOD RECS] {mood['context']} - {mood['activity']}")

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get("https://api.spotify.com/v1/recommendations",
                headers={"Authorization": f"Bearer {token}"},
                params={"limit": 20, "seed_genres": ",".join(mood["genres"][:2]),
                        "target_energy": mood["energy"], "target_valence": mood["valence"],
                        "min_tempo": mood["tempo_min"], "max_tempo": mood["tempo_max"]})
            if resp.status_code != 200:
                return {"mood": mood, "tracks": [], "message": "Spotify API error"}

            tracks = [{
                "title": t["name"], "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                "spotify_id": t["id"], "preview_url": t.get("preview_url"),
                "artwork": t.get("album", {}).get("images", [{}])[0].get("url"), "duration_ms": t.get("duration_ms"),
            } for t in resp.json().get("tracks", [])]

            return {"mood": mood, "tracks": tracks, "track_count": len(tracks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
