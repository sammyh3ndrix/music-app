from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import httpx
import os
import re
import json as _json

router = APIRouter(prefix="/lyrics", tags=["lyrics analysis"])

GENIUS_API_KEY = os.getenv("GENIUS_API_KEY", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


async def _fetch_genius_lyrics(track: str, artist: str) -> str | None:
    if not GENIUS_API_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get("https://api.genius.com/search", params={"q": f"{track} {artist}"},
                headers={"Authorization": f"Bearer {GENIUS_API_KEY}"})
            hits = resp.json().get("response", {}).get("hits", [])
            if not hits:
                return None

            song_url = hits[0]["result"].get("url")
            song_title = hits[0]["result"].get("full_title")
            if not song_url:
                return None

            page = await client.get(song_url, headers={"User-Agent": "Mozilla/5.0"})
            html = page.text

            blocks = re.findall(r'data-lyrics-container="true"[^>]*>(.*?)</div>', html, re.DOTALL)
            if not blocks:
                blocks = re.findall(r'<div class="Lyrics__Container[^"]*">(.*?)</div>', html, re.DOTALL)
            if not blocks:
                return f"[Lyrics for {song_title} found but could not be extracted. Visit: {song_url}]"

            raw = " ".join(blocks)
            raw = re.sub(r"<br\s*/?>", "\n", raw)
            raw = re.sub(r"<[^>]+>", "", raw)
            raw = raw.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&#x27;", "'").replace("&quot;", '"')
            return raw.strip()[:5000]
    except Exception as e:
        print(f"[LYRICS] Genius error: {e}")
        return None


@router.get("/analyze/{track}/{artist}")
async def analyze_lyrics(track: str, artist: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Deep lyrical analysis: themes, sentiment, rhyme density, literary devices, emotional arc."""
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="OpenAI not configured")

    print(f"[LYRICS ANALYSIS] {track} by {artist}")

    lyrics = await _fetch_genius_lyrics(track, artist)
    if not lyrics:
        return {"track": track, "artist": artist, "lyrics_found": False, "message": "Could not fetch lyrics"}

    try:
        from openai import OpenAI
        client = OpenAI(api_key=OPENAI_API_KEY)

        system = """You are a music lyric analyst and literary critic. Analyze the given lyrics deeply.
Return JSON with:
- "summary": 2-3 sentence overview
- "themes": list of main themes
- "sentiment": {"overall": "positive/negative/mixed/neutral", "score": -1.0 to 1.0, "progression": "how sentiment shifts"}
- "rhyme_analysis": {"density": "low/medium/high", "schemes": list of schemes found, "notable_bars": list of 2-3 standout rhyme patterns quoted}
- "literary_devices": list of {"device": name, "example": quoted line, "explanation": brief}
- "emotional_arc": list of {"section": "verse 1/chorus/etc", "emotion": dominant emotion, "intensity": 1-10}
- "storytelling": {"structure": "narrative/stream-of-consciousness/vignettes/etc", "perspective": "1st/2nd/3rd person"}
- "vocabulary_level": "simple/moderate/complex/literary"
- "cultural_references": list of notable references
- "overall_score": 1-100 lyrical quality rating
Return ONLY JSON."""

        resp = client.chat.completions.create(model="gpt-4o", max_tokens=1200, temperature=0.3,
            messages=[{"role": "system", "content": system},
                      {"role": "user", "content": f'Analyze lyrics for "{track}" by {artist}:\n\n{lyrics}'}])
        text = resp.choices[0].message.content.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
        analysis = _json.loads(text)

        return {"track": track, "artist": artist, "lyrics_found": True,
                "lyrics_preview": lyrics[:500] + "..." if len(lyrics) > 500 else lyrics, "analysis": analysis}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
