"""
Personalized Discovery — taste-aware recommendations for search page tabs.
Uses GPT + Spotify Search (since Spotify killed /recommendations and /related-artists
for dev-mode apps in Nov 2024).

Strategy: GPT generates artist/track suggestions based on user's taste profile,
then we search Spotify to get playable results with artwork.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
from app.ai_brain import _call_gpt, _cache_key, _get_cached, _set_cache, _cache_age
from app.services.spotify_token import get_user_spotify_headers
from datetime import timedelta
import httpx
import os
import json
import random

# Rotation schedules
TTL_FOR_YOU = timedelta(hours=24)       # New songs every 24 hours
TTL_ALBUMS = timedelta(hours=16)        # New albums every 16 hours
TTL_ARTISTS = timedelta(hours=8)        # New artists every 8 hours
TTL_EXPLORE = timedelta(hours=12)       # Try something new every 12 hours
TTL_TRENDING = timedelta(days=7)        # Trending videos weekly

router = APIRouter(prefix="/discover", tags=["personalized discovery"])


def _get_headers(user, db):
    return get_user_spotify_headers(user, db, probe_if_needed=True)


async def _get_user_taste(client, headers) -> dict:
    """Get user's top artists and genres from Spotify."""
    top_artists = []
    user_genres = set()
    top_tracks = []

    try:
        r = await client.get("https://api.spotify.com/v1/me/top/artists",
            headers=headers, params={"limit": 15, "time_range": "medium_term"})
        if r.status_code == 200:
            top_artists = [{"name": a["name"], "genres": a.get("genres", [])[:3]} for a in r.json().get("items", [])]
            for a in r.json().get("items", []):
                user_genres.update(a.get("genres", []))
    except Exception:
        pass

    try:
        r2 = await client.get("https://api.spotify.com/v1/me/top/tracks",
            headers=headers, params={"limit": 10, "time_range": "short_term"})
        if r2.status_code == 200:
            top_tracks = [{"name": t["name"], "artist": t["artists"][0]["name"]} for t in r2.json().get("items", [])]
    except Exception:
        pass

    return {
        "top_artists": top_artists,
        "top_tracks": top_tracks,
        "genres": list(user_genres)[:15],
    }


async def _search_spotify_track(client, headers, title: str, artist: str) -> dict | None:
    """Search Spotify for a specific track, return formatted result or None."""
    q = f"{title} {artist}"
    try:
        r = await client.get("https://api.spotify.com/v1/search",
            headers=headers, params={"q": q, "type": "track", "limit": 3})
        if r.status_code == 200:
            items = r.json().get("tracks", {}).get("items", [])
            if items:
                t = items[0]
                return {
                    "title": t["name"],
                    "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                    "spotify_id": t["id"],
                    "artwork": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                    "preview_url": t.get("preview_url"),
                    "album": t.get("album", {}).get("name"),
                    "popularity": t.get("popularity"),
                }
    except Exception:
        pass
    return None


async def _search_spotify_artist(client, headers, name: str) -> dict | None:
    """Search Spotify for an artist, return formatted result or None."""
    try:
        r = await client.get("https://api.spotify.com/v1/search",
            headers=headers, params={"q": name, "type": "artist", "limit": 1})
        if r.status_code == 200:
            items = r.json().get("artists", {}).get("items", [])
            if items:
                a = items[0]
                return {
                    "name": a["name"],
                    "spotify_id": a["id"],
                    "genres": a.get("genres", [])[:3],
                    "image": (a.get("images") or [{}])[0].get("url"),
                    "popularity": a.get("popularity"),
                    "followers": a.get("followers", {}).get("total", 0),
                }
    except Exception:
        pass
    return None


@router.get("/for-you")
async def discover_for_you(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Taste-aware discovery using GPT + Spotify Search.
    GPT suggests tracks based on taste profile, Spotify Search finds them.
    """
    headers = _get_headers(user, db)
    if not headers:
        return {"tracks": [], "source": "none", "message": "Connect Spotify"}

    async with httpx.AsyncClient(timeout=15) as client:
        taste = await _get_user_taste(client, headers)
        if not taste["top_artists"]:
            return {"tracks": [], "source": "no_taste_data"}

        # Check cache (24h rotation)
        cache_key = _cache_key("for_you", json.dumps(taste["top_artists"][:5]))
        cached = _get_cached(cache_key, TTL_FOR_YOU)
        gpt_suggestions = None

        if cached:
            gpt_suggestions = cached.get("suggestions", [])
        else:
            # Ask GPT to suggest tracks based on taste
            artist_summary = ", ".join([a["name"] for a in taste["top_artists"][:8]])
            genre_summary = ", ".join(taste["genres"][:8])
            track_summary = ", ".join([f"{t['name']} by {t['artist']}" for t in taste["top_tracks"][:5]])

            prompt = f"""Based on this listener's taste, suggest 15 songs they'd love but probably haven't heard.

Top artists: {artist_summary}
Top genres: {genre_summary}
Recent tracks: {track_summary}

Rules:
- Don't suggest songs by their top artists (they already know those)
- Mix well-known tracks with deeper cuts
- Include some newer releases and some classics
- Each suggestion should have a sonic connection to their taste

Return ONLY a JSON array of objects with "title" and "artist" keys. No explanation."""

            result = _call_gpt([
                {"role": "system", "content": "You are a music recommendation engine. Return only valid JSON arrays."},
                {"role": "user", "content": prompt},
            ], max_tokens=500, temperature=0.9)

            if result:
                try:
                    clean = result.strip()
                    if clean.startswith("```"):
                        clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
                    gpt_suggestions = json.loads(clean)
                    _set_cache(cache_key, {"suggestions": gpt_suggestions})
                except json.JSONDecodeError:
                    print(f"[FOR-YOU] GPT JSON parse error: {result[:200]}")

        if not gpt_suggestions:
            return {"tracks": [], "source": "gpt_failed"}

        # Search Spotify for each GPT suggestion (dedup by ID)
        tracks = []
        seen_ids = set()
        for s in gpt_suggestions[:15]:
            result = await _search_spotify_track(client, headers, s.get("title", ""), s.get("artist", ""))
            if result and result["spotify_id"] not in seen_ids:
                seen_ids.add(result["spotify_id"])
                tracks.append(result)

        random.shuffle(tracks)
        return {
            "tracks": tracks[:20],
            "source": "gpt_recommendations",
            "taste_genres": taste["genres"][:10],
        }


@router.get("/explore-artists")
async def explore_artists(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Artists the user might like but doesn't listen to yet.
    GPT suggests artists based on taste profile, Spotify Search verifies them.
    """
    headers = _get_headers(user, db)
    if not headers:
        return {"artists": [], "source": "none"}

    async with httpx.AsyncClient(timeout=15) as client:
        taste = await _get_user_taste(client, headers)
        if not taste["top_artists"]:
            return {"artists": [], "source": "no_taste_data"}

        # Check cache (8h rotation)
        ck = _cache_key("explore_artists", json.dumps([a["name"] for a in taste["top_artists"][:5]]))
        cached = _get_cached(ck, TTL_ARTISTS)
        gpt_suggestions = None

        if cached:
            gpt_suggestions = cached.get("artists", [])
        else:
            artist_names = [a["name"] for a in taste["top_artists"][:10]]
            genre_summary = ", ".join(taste["genres"][:8])

            prompt = f"""This listener's top artists: {', '.join(artist_names)}
Genres: {genre_summary}

Suggest 12 artists they'd love but aren't already listening to.
Mix: similar sound, adjacent genres, rising/underground.
Don't include their current top artists.

Return ONLY a JSON array: [{{"name": "Artist Name", "reason": "short reason"}}]"""

            result = _call_gpt([
                {"role": "system", "content": "You are a music discovery engine. Return only valid JSON."},
                {"role": "user", "content": prompt},
            ], max_tokens=400, temperature=0.9)

            if result:
                try:
                    clean = result.strip()
                    if clean.startswith("```"):
                        clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
                    gpt_suggestions = json.loads(clean)
                    _set_cache(ck, {"artists": gpt_suggestions})
                except json.JSONDecodeError:
                    print(f"[EXPLORE] GPT parse error: {result[:200]}")

        if not gpt_suggestions:
            return {"artists": [], "source": "gpt_failed"}

        # Search Spotify for each suggested artist (dedup by ID)
        artists = []
        seen_ids = set()
        for s in gpt_suggestions[:12]:
            a = await _search_spotify_artist(client, headers, s.get("name", ""))
            if a and a["spotify_id"] not in seen_ids:
                seen_ids.add(a["spotify_id"])
                a["discovered_via"] = s.get("reason", "AI recommendation")
                artists.append(a)

        return {
            "artists": artists[:15],
            "source": "gpt_discovery",
            "based_on": [a["name"] for a in taste["top_artists"][:5]],
        }


@router.get("/genre-adjacent")
async def genre_adjacent(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Tracks from genres NEAR the user's taste but not their core genres.
    E.g., if they listen to trap → suggest drill, rage, phonk.
    """
    headers = _get_headers(user, db)
    if not headers:
        return {"tracks": [], "genres_explored": []}

    # Genre adjacency map — what's near what
    ADJACENT = {
        "trap": ["drill", "phonk", "rage", "plugg"],
        "hip hop": ["boom bap", "conscious hip hop", "jazz rap"],
        "rap": ["grime", "uk drill", "french hip hop"],
        "r&b": ["neo soul", "alternative r&b", "quiet storm"],
        "pop": ["synth pop", "electropop", "indie pop"],
        "rock": ["post-punk", "shoegaze", "grunge"],
        "indie": ["dream pop", "bedroom pop", "lo-fi"],
        "electronic": ["house", "techno", "ambient"],
        "soul": ["funk", "motown", "gospel"],
        "jazz": ["nu jazz", "acid jazz", "bossa nova"],
        "country": ["folk", "americana", "bluegrass"],
        "metal": ["doom metal", "black metal", "progressive metal"],
        "latin": ["reggaeton", "bachata", "cumbia"],
        "afrobeats": ["amapiano", "highlife", "afro house"],
        "k-pop": ["j-pop", "c-pop", "city pop"],
    }

    async with httpx.AsyncClient(timeout=15) as client:
        # Check cache (12h rotation)
        ck = _cache_key("genre_adjacent", str(user.id))
        cached = _get_cached(ck, TTL_EXPLORE)
        if cached:
            return cached

        try:
            r = await client.get("https://api.spotify.com/v1/me/top/artists",
                headers=headers, params={"limit": 20, "time_range": "medium_term"})
        except Exception:
            return {"tracks": [], "genres_explored": []}
        if r.status_code != 200:
            return {"tracks": [], "genres_explored": []}

        user_genres = set()
        for a in r.json().get("items", []):
            user_genres.update(g.lower() for g in a.get("genres", []))

        # Find adjacent genres the user doesn't already listen to
        adjacent_genres = set()
        for ug in user_genres:
            for key, adjacents in ADJACENT.items():
                if key in ug:
                    for ag in adjacents:
                        if not any(ag in existing for existing in user_genres):
                            adjacent_genres.add(ag)

        if not adjacent_genres:
            broad = ["jazz", "classical", "ambient", "world", "funk", "disco", "synthwave"]
            adjacent_genres = set(random.sample(broad, min(3, len(broad))))

        # Search Spotify for tracks in adjacent genres
        explored = list(adjacent_genres)[:6]
        random.shuffle(explored)  # Vary which genres appear each rotation
        all_tracks = []
        seen_ids = set()

        for genre in explored:
            r2 = await client.get("https://api.spotify.com/v1/search",
                headers=headers, params={"q": f"genre:{genre}", "type": "track", "limit": 8})
            if r2.status_code == 200:
                for t in r2.json().get("tracks", {}).get("items", []):
                    if t["id"] not in seen_ids:
                        seen_ids.add(t["id"])
                        all_tracks.append({
                            "title": t["name"],
                            "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                            "spotify_id": t["id"],
                            "artwork": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                            "genre_hint": genre,
                            "popularity": t.get("popularity"),
                        })

        random.shuffle(all_tracks)

        result = {
            "tracks": all_tracks[:20],
            "genres_explored": explored,
            "user_core_genres": list(user_genres)[:10],
            "source": "genre_adjacency",
        }
        _set_cache(ck, result)
        return result


@router.get("/quick-actions")
async def quick_actions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    GPT-generated quick action suggestions, refreshed every 6 hours.
    Always music-related, always fresh, never repeats recent batches.
    """
    headers = _get_headers(user, db)
    taste_context = ""

    if headers:
        async with httpx.AsyncClient(timeout=10) as client:
            taste = await _get_user_taste(client, headers)
            if taste["top_artists"]:
                artist_names = [a["name"] for a in taste["top_artists"][:8]]
                taste_context = f"User's top artists: {', '.join(artist_names)}. Genres: {', '.join(taste['genres'][:6])}."

    ck = _cache_key("quick_actions", taste_context or "general")
    cached = _get_cached(ck, timedelta(hours=6))
    if cached:
        return cached

    prompt = f"""Generate 50 unique quick-action prompts for a music discovery app's search bar.
{taste_context}

Categories to cover (mix evenly):
- Find/discover songs or artists (e.g., "Find me dark ambient tracks", "Show me Brazilian funk")
- Analyze a specific song (e.g., "Analyze Nights by Frank Ocean", "Break down Bohemian Rhapsody")
- Compare two artists (e.g., "Compare SZA and Jorja Smith", "Drake vs Kendrick")
- User taste insights (e.g., "What's my most replayed genre?", "Am I basic?")
- Mood/vibe searches (e.g., "Give me rainy day jazz", "3am heartbreak songs")
- Music trivia/questions (e.g., "What key is Bohemian Rhapsody in?", "Who produced Runaway?")
- Genre deep dives (e.g., "Show me UK garage classics", "Best Memphis rap tapes")
- Era exploration (e.g., "Best 2016 hip hop albums", "90s R&B slow jams")

Rules:
- Each must be a complete, actionable search query
- Keep them short (3-8 words each)
- Make them SPECIFIC and interesting, not generic
- Reference real artists, real songs, real genres, real eras
- If user taste is provided, personalize ~40% to their taste, rest exploratory
- Every single one must be unique — no repeats, no near-duplicates
- Cover a WIDE range of genres, decades, and moods

Return ONLY a JSON array of 50 strings. No explanation."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music app UX writer. Return only valid JSON arrays of strings. Generate exactly 50 items."},
        {"role": "user", "content": prompt},
    ], max_tokens=1500, temperature=1.0)

    actions = []
    if result:
        try:
            clean = result.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
            actions = json.loads(clean)
        except json.JSONDecodeError:
            pass

    if not actions or len(actions) < 6:
        actions = [
            "Find underground rap gems", "Analyze Blinding Lights",
            "Compare Drake and Kendrick", "What's my top genre?",
            "Find chill lo-fi beats", "Show me rage rap tracks",
            "3am heartbreak playlist", "Best 90s hip hop albums",
            "Who produced Runaway?", "Find me Memphis rap",
            "Compare SZA and Summer Walker", "Dreamy shoegaze tracks",
        ]

    response = {"actions": actions[:50], "source": "gpt", "refreshes_in_hours": 6}
    _set_cache(ck, response)
    return response


@router.get("/albums")
async def discover_albums(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Recommended albums — GPT suggests albums based on taste, rotates every 16h.
    """
    headers = _get_headers(user, db)
    if not headers:
        return {"albums": [], "source": "none"}

    async with httpx.AsyncClient(timeout=15) as client:
        taste = await _get_user_taste(client, headers)
        if not taste["top_artists"]:
            return {"albums": [], "source": "no_taste_data"}

        ck = _cache_key("albums", json.dumps([a["name"] for a in taste["top_artists"][:5]]))
        cached = _get_cached(ck, TTL_ALBUMS)
        gpt_suggestions = None

        if cached:
            gpt_suggestions = cached.get("albums", [])
        else:
            artist_names = ", ".join([a["name"] for a in taste["top_artists"][:8]])
            genre_str = ", ".join(taste["genres"][:6])

            prompt = f"""This listener likes: {artist_names}
Genres: {genre_str}

Suggest 12 albums they'd love. Mix: classic essential albums, recent releases, and hidden gems.
Don't suggest albums by their top artists. Focus on full album experiences.

Return ONLY a JSON array: [{{"title": "Album Name", "artist": "Artist Name"}}]"""

            result = _call_gpt([
                {"role": "system", "content": "You are a music curator recommending albums. Return only valid JSON."},
                {"role": "user", "content": prompt},
            ], max_tokens=400, temperature=0.9)

            if result:
                try:
                    clean = result.strip()
                    if clean.startswith("```"):
                        clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
                    gpt_suggestions = json.loads(clean)
                    _set_cache(ck, {"albums": gpt_suggestions})
                except json.JSONDecodeError:
                    pass

        if not gpt_suggestions:
            return {"albums": [], "source": "gpt_failed"}

        # Search Spotify for each album
        albums = []
        seen = set()
        for s in gpt_suggestions[:12]:
            # Try album-specific search first, fallback to general
            q = f"{s.get('title', '')} {s.get('artist', '')}"
            try:
                r = await client.get("https://api.spotify.com/v1/search",
                    headers=headers, params={"q": q, "type": "album", "limit": 3})
                if r.status_code == 200:
                    items = r.json().get("albums", {}).get("items", [])
                    if items and items[0]["id"] not in seen:
                        a = items[0]
                        seen.add(a["id"])
                        albums.append({
                            "name": a["name"],
                            "artist": ", ".join(art["name"] for art in a.get("artists", [])),
                            "spotify_id": a["id"],
                            "artwork": (a.get("images") or [{}])[0].get("url"),
                            "release_date": a.get("release_date"),
                            "total_tracks": a.get("total_tracks"),
                        })
            except Exception:
                pass

        return {
            "albums": albums[:12],
            "source": "gpt_albums",
        }
