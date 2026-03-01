from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
import os
import re
import asyncio

router = APIRouter(prefix="/samples", tags=["sample detection"])

GENIUS_API_KEY = os.getenv("GENIUS_API_KEY", "")


async def _search_whosampled(track: str, artist: str) -> dict:
    results = {"samples_used": [], "sampled_by": [], "interpolations": []}
    try:
        slug_artist = re.sub(r"[^a-zA-Z0-9]+", "-", artist).strip("-")
        slug_track = re.sub(r"[^a-zA-Z0-9]+", "-", track).strip("-")
        url = f"https://www.whosampled.com/{slug_artist}/{slug_track}/"

        async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code != 200:
                return results
            html = resp.text
            contains = re.findall(r'Contains samples? of.*?<span class="trackName">(.+?)</span>.*?by <span class="trackArtist">(.+?)</span>', html, re.DOTALL)
            for t, a in contains[:10]:
                results["samples_used"].append({"title": t.strip(), "artist": a.strip()})
            sampled = re.findall(r'Was sampled in.*?<span class="trackName">(.+?)</span>.*?by <span class="trackArtist">(.+?)</span>', html, re.DOTALL)
            for t, a in sampled[:10]:
                results["sampled_by"].append({"title": t.strip(), "artist": a.strip()})
    except Exception as e:
        print(f"[SAMPLES] WhoSampled error: {e}")
    return results


async def _search_genius_samples(track: str, artist: str) -> list[dict]:
    if not GENIUS_API_KEY:
        return []
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get("https://api.genius.com/search", params={"q": f"{track} {artist}"},
                headers={"Authorization": f"Bearer {GENIUS_API_KEY}"})
            hits = resp.json().get("response", {}).get("hits", [])
            if not hits:
                return []
            song_id = hits[0]["result"]["id"]
            song_resp = await client.get(f"https://api.genius.com/songs/{song_id}",
                headers={"Authorization": f"Bearer {GENIUS_API_KEY}"})
            song = song_resp.json().get("response", {}).get("song", {})
            relationships = []
            for rel in song.get("song_relationships", []):
                for s in rel.get("songs", []):
                    relationships.append({
                        "type": rel.get("relationship_type", ""),
                        "title": s.get("title"),
                        "artist": s.get("primary_artist", {}).get("name"),
                        "url": s.get("url"),
                    })
            return relationships
    except Exception as e:
        print(f"[SAMPLES] Genius error: {e}")
        return []


@router.get("/detect/{track}/{artist}")
async def detect_samples(track: str, artist: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Detect samples, interpolations, and covers for a track."""
    whosampled, genius = await asyncio.gather(_search_whosampled(track, artist), _search_genius_samples(track, artist))

    samples_in = [r for r in genius if "sample" in r["type"].lower() and "sampled" not in r["type"].lower()]
    sampled_by = [r for r in genius if "sampled" in r["type"].lower()]
    interpolations = [r for r in genius if "interpolat" in r["type"].lower()]

    return {
        "track": track, "artist": artist,
        "whosampled": whosampled, "genius_relationships": genius,
        "summary": {
            "samples_used": whosampled["samples_used"] + samples_in,
            "sampled_by": whosampled["sampled_by"] + sampled_by,
            "interpolations": whosampled.get("interpolations", []) + interpolations,
            "covers": [r for r in genius if "cover" in r["type"].lower()],
            "remixes": [r for r in genius if "remix" in r["type"].lower()],
        },
        "total_connections": len(whosampled["samples_used"]) + len(whosampled["sampled_by"]) + len(genius),
    }
