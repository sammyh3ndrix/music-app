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
    """Get recommendations based on current time + user's actual taste."""
    token = getattr(user, "spotify_access_token", None)
    mood = _infer_mood_context()

    if not token:
        return {"mood": mood, "tracks": [], "message": "Connect Spotify for personalized recommendations"}

    print(f"[MOOD RECS] {mood['context']} - {mood['activity']}")

    try:
        from app.ai_brain import _call_gpt, _cache_key, _get_cached, _set_cache
        from datetime import timedelta
        import json

        async with httpx.AsyncClient(timeout=15) as client:
            headers = {"Authorization": f"Bearer {token}"}

            # Get user's top artists for taste context
            user_artists = []
            user_genres = set()
            artist_resp = await client.get("https://api.spotify.com/v1/me/top/artists",
                headers=headers, params={"limit": 10, "time_range": "short_term"})
            if artist_resp.status_code == 200:
                for a in artist_resp.json().get("items", []):
                    user_artists.append(a["name"])
                    user_genres.update(a.get("genres", []))

            # Use GPT to suggest mood-appropriate tracks based on user taste
            ck = _cache_key("mood", f"{mood['context']}:{','.join(user_artists[:5])}")
            cached = _get_cached(ck)
            gpt_suggestions = None

            if cached:
                gpt_suggestions = cached.get("tracks", [])
            else:
                taste_str = ", ".join(user_artists[:8]) if user_artists else "general listener"
                genre_str = ", ".join(list(user_genres)[:6]) if user_genres else ", ".join(mood["genres"])

                prompt = f"""Suggest 15 songs perfect for: {mood['description']}
Time: {mood['context']} ({mood['activity']})
Energy level: {mood['energy']:.0%}
Listener's taste: {taste_str}
Genres they like: {genre_str}

Pick songs that match both the mood AND their taste. Mix familiar vibes with fresh picks.
Return ONLY a JSON array: [{{"title": "Song", "artist": "Artist"}}]"""

                result = _call_gpt([
                    {"role": "system", "content": "You are a mood-based music recommendation engine. Return only valid JSON."},
                    {"role": "user", "content": prompt},
                ], max_tokens=500, temperature=0.8)

                if result:
                    try:
                        clean = result.strip()
                        if clean.startswith("```"):
                            clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
                        gpt_suggestions = json.loads(clean)
                        _set_cache(ck, {"tracks": gpt_suggestions})
                    except json.JSONDecodeError:
                        pass

            # Search Spotify for each suggestion
            tracks = []
            for s in (gpt_suggestions or [])[:15]:
                q = f"{s.get('title', '')} {s.get('artist', '')}"
                try:
                    r = await client.get("https://api.spotify.com/v1/search",
                        headers=headers, params={"q": q, "type": "track", "limit": 1})
                    if r.status_code == 200:
                        items = r.json().get("tracks", {}).get("items", [])
                        if items:
                            t = items[0]
                            tracks.append({
                                "title": t["name"],
                                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                "spotify_id": t["id"],
                                "preview_url": t.get("preview_url"),
                                "artwork": t.get("album", {}).get("images", [{}])[0].get("url"),
                                "duration_ms": t.get("duration_ms"),
                            })
                except Exception:
                    pass

            mood["personalized"] = bool(user_artists)
            mood["user_genres_used"] = list(user_genres)[:10]

            return {"mood": mood, "tracks": tracks, "track_count": len(tracks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
