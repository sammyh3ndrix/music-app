from __future__ import annotations
import asyncio
from typing import Any
import httpx
from sqlalchemy.orm import Session
from app.models import User, Playlist

async def _profiles_search(query: str, db: Session) -> list[dict[str, Any]]:
    from app.models import User
    rows = db.query(User).filter(User.is_public == True).limit(40).all()
    q = query.lower().strip()
    out=[]
    for u in rows:
        blob = f"{u.username or ""} {u.display_name or ""} {u.bio or ""}".lower()
        if q and q not in blob:
            continue
        out.append({"id":u.id,"username":u.username,"display_name":u.display_name,"bio":u.bio,"profile_picture":u.profile_picture or u.avatar_url,"public_playlists":[]})
    return out


async def _public_playlists(query: str, mood: str | None, genre: str | None, popularity: int | None, db: Session) -> list[dict[str, Any]]:
    from app.models import Playlist, PlaylistItem, User
    rows = db.query(Playlist).filter((Playlist.visibility == "public") | (Playlist.is_public == True)).order_by(Playlist.created_at.desc()).limit(60).all()
    q = query.lower().strip()
    out=[]
    for p in rows:
        owner = db.query(User).filter(User.id == p.user_id, User.is_public == True).first()
        if not owner:
            continue
        items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
        g = next((i.genre for i in items if i.genre), None)
        m = next((i.mood for i in items if i.mood), None)
        pop_vals=[i.popularity for i in items if isinstance(i.popularity,int)]
        pop_avg = int(sum(pop_vals)/len(pop_vals)) if pop_vals else None
        blob=f"{p.name or ""} {p.description or ""} {owner.username or ""}".lower()
        if q and q not in blob:
            continue
        if genre and g and genre.lower() not in (g or "").lower():
            continue
        if mood and m and mood.lower() not in (m or "").lower():
            continue
        if popularity is not None and pop_avg is not None and pop_avg < popularity:
            continue
        out.append({"id":p.id,"name":p.name,"cover_image":p.cover_image,"description":p.description,"track_count":len(items),"creator":{"username":owner.username,"display_name":owner.display_name,"profile_picture":owner.profile_picture or owner.avatar_url},"genre":g,"mood":m,"popularity":pop_avg})
    return out


async def _spotify_track_search(query: str, user: User) -> list[dict[str, Any]]:
    if not user.spotify_access_token:
        return []
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://api.spotify.com/v1/search", params={"q":query,"type":"track","limit":12}, headers={"Authorization": f"Bearer {user.spotify_access_token}"})
        if r.status_code == 200:
            return r.json().get("tracks",{}).get("items",[])
    return []


async def run_plan(intent: str, parsed: dict[str, Any], user: User, db: Session) -> dict[str, Any]:
    q = parsed.get("raw", "")
    c = parsed.get("constraints", {})

    if intent == "profiles":
        rows = await _profiles_search(q, db)
        return {"intent": intent, "confidence": 92, "sources": ["profiles"], "results": {"profiles": rows}, "followups": ["Open profile", "Message creator", "Show public playlists"]}

    if intent == "playlists":
        rows = await _public_playlists(q, c.get("mood"), c.get("genre"), c.get("popularity_min"), db)
        return {"intent": intent, "confidence": 90, "sources": ["playlists"], "results": {"playlists": rows}, "followups": ["Save to Library", "Open creator profile", "Run match check"]}

    if intent in ["tracks", "discover", "ask", "artists", "compare"]:
        # parallel fetch foundation
        tasks = [
            _spotify_track_search(q, user),
            _public_playlists(q, c.get("mood"), c.get("genre"), c.get("popularity_min"), db),
            _profiles_search(q, db),
        ]
        track_rows, playlist_rows, profile_rows = await asyncio.gather(*tasks, return_exceptions=False)
        # simple confidence heuristic
        confidence = 75
        if track_rows:
            confidence += 8
        if playlist_rows:
            confidence += 4
        if profile_rows:
            confidence += 3
        confidence = min(confidence, 98)

        return {
            "intent": intent,
            "confidence": confidence,
            "sources": ["spotify", "playlists", "profiles"],
            "results": {
                "tracks": track_rows,
                "playlists": playlist_rows,
                "profiles": profile_rows,
            },
            "followups": [
                "Compare these tracks",
                "Save to Library",
                "Show similar artists",
            ],
            "fallback": "If Spotify is unavailable, results are derived from public playlists/profiles only.",
        }

    return {"intent": "ask", "confidence": 60, "sources": [], "results": {}, "followups": []}

