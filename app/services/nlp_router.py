from __future__ import annotations


def classify_intent(q: str) -> str:
    t = (q or "").lower()
    if any(x in t for x in ["compare", " vs ", "versus"]):
        return "compare"
    if any(x in t for x in ["profile", "user", "creator", "@"]):
        return "profiles"
    if any(x in t for x in ["playlist", "playlists"]):
        return "playlists"
    if any(x in t for x in ["track", "song", "songs"]):
        return "tracks"
    if any(x in t for x in ["artist", "artists", "who sounds like", "similar artist"]):
        return "artists"
    if any(x in t for x in ["discover", "find", "recommend", "underground", "trending"]):
        return "discover"
    return "ask"
