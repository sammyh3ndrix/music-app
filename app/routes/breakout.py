from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, ListenHistory
from app.auth import get_current_user
from app.services.spotify_token import get_user_spotify_headers
import httpx

router = APIRouter(prefix="/breakout", tags=["breakout detection"])


@router.get("/detect")
async def detect_breakouts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Predict which artists in your library are about to blow up."""
    headers = get_user_spotify_headers(user, db, probe_if_needed=True)
    if not headers:
        raise HTTPException(status_code=400, detail="Connect Spotify first")

    history = db.query(ListenHistory).filter(ListenHistory.user_id == user.id).all()
    artist_ids = set()
    for h in history:
        track = db.query(Track).filter(Track.id == h.track_id).first()
        if track and getattr(track, 'spotify_artist_id', None):
            artist_ids.add(track.spotify_artist_id)

    if not artist_ids:
        return {"breakout_artists": [], "message": "Listen to more music to get breakout predictions"}

    breakouts = []
    ids_list = list(artist_ids)[:50]
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(f"https://api.spotify.com/v1/artists?ids={','.join(ids_list)}",
                headers=headers)
            if resp.status_code != 200:
                raise HTTPException(status_code=502, detail="Spotify API error")

            for artist in resp.json().get("artists", []):
                followers = artist.get("followers", {}).get("total", 0)
                popularity = artist.get("popularity", 0)
                if followers >= 50000:
                    continue

                score = 0
                reasons = []

                if followers > 0:
                    pop_ratio = popularity / (followers / 1000)
                    if pop_ratio > 5:
                        score += 30; reasons.append(f"High pop-to-follower ratio ({pop_ratio:.1f})")
                    elif pop_ratio > 2:
                        score += 15; reasons.append(f"Growing signal ({pop_ratio:.1f})")

                if popularity > 50:
                    score += 25; reasons.append(f"Strong popularity ({popularity}/100)")
                elif popularity > 30:
                    score += 15; reasons.append(f"Rising ({popularity}/100)")

                trending_genres = {"rage rap", "melodic rap", "hyperpop", "afrobeats", "amapiano", "pluggnb", "jersey club", "latin trap"}
                genre_overlap = set(g.lower() for g in artist.get("genres", [])) & trending_genres
                if genre_overlap:
                    score += 20; reasons.append(f"Hot genre: {', '.join(genre_overlap)}")

                if followers < 5000:
                    score += 15; reasons.append("Ultra-early (<5K)")
                elif followers < 15000:
                    score += 10; reasons.append("Early stage (<15K)")

                if score > 20:
                    breakouts.append({
                        "name": artist["name"], "spotify_id": artist["id"],
                        "image": artist.get("images", [{}])[0].get("url"),
                        "followers": followers, "popularity": popularity,
                        "genres": artist.get("genres", []),
                        "breakout_probability": min(score, 99), "reasons": reasons,
                        "spotify_url": artist.get("external_urls", {}).get("spotify"),
                    })
    except httpx.HTTPError as e:
        raise HTTPException(status_code=502, detail="Failed to analyze artists")

    breakouts.sort(key=lambda x: x["breakout_probability"], reverse=True)
    return {"breakout_artists": breakouts[:15], "total_analyzed": len(ids_list)}
