from __future__ import annotations
import re
from typing import Any

MOOD_TERMS = ["chill", "dark", "happy", "sad", "aggressive", "melodic", "energetic", "calm"]
GENRE_TERMS = ["rap", "hip-hop", "r&b", "pop", "rock", "electronic", "afrobeats", "drill"]
PLATFORM_TERMS = ["spotify", "deezer", "soundcloud", "audiomack"]


def parse_query(q: str) -> dict[str, Any]:
    text = (q or "").strip()
    lower = text.lower()

    constraints: dict[str, Any] = {}
    mood = next((m for m in MOOD_TERMS if m in lower), None)
    genre = next((g for g in GENRE_TERMS if g in lower), None)
    platform = next((p for p in PLATFORM_TERMS if p in lower), None)
    if mood:
        constraints["mood"] = mood
    if genre:
        constraints["genre"] = genre
    if platform:
        constraints["platform"] = platform

    pop_match = re.search(r"popularity\s*(>=|>|=)\s*(\d{1,3})", lower)
    if pop_match:
        constraints["popularity_min"] = int(pop_match.group(2))

    bpm_match = re.search(r"(\d{2,3})\s*bpm", lower)
    if bpm_match:
        constraints["bpm"] = int(bpm_match.group(1))

    entities = {
        "track": None,
        "artist": None,
    }

    by_match = re.search(r"(.+?)\s+by\s+(.+)", text, flags=re.I)
    if by_match:
        entities["track"] = by_match.group(1).strip()
        entities["artist"] = by_match.group(2).strip()

    return {
        "raw": text,
        "constraints": constraints,
        "entities": entities,
    }
