"""
AI Brain — GPT-3.5-turbo powered music intelligence layer.
Keeps calls minimal and cached to control cost.
"""
import os
import httpx
import json
import hashlib
from datetime import datetime, timedelta
from typing import Optional

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
MODEL = "gpt-3.5-turbo"  # cheapest, upgrade to gpt-4o later

# In-memory cache to avoid repeat calls (survives per server process)
_cache: dict[str, tuple[datetime, dict]] = {}
CACHE_TTL = timedelta(hours=6)


def _cache_key(prefix: str, text: str) -> str:
    return prefix + ":" + hashlib.md5(text.lower().strip().encode()).hexdigest()


def _get_cached(key: str, ttl: timedelta = None) -> Optional[dict]:
    if key in _cache:
        ts, val = _cache[key]
        effective_ttl = ttl or CACHE_TTL
        if datetime.utcnow() - ts < effective_ttl:
            return val
        del _cache[key]
    return None


def _set_cache(key: str, val: dict):
    _cache[key] = (datetime.utcnow(), val)
    # Evict old entries if cache gets big
    if len(_cache) > 500:
        cutoff = datetime.utcnow() - CACHE_TTL
        to_del = [k for k, (ts, _) in _cache.items() if ts < cutoff]
        for k in to_del:
            del _cache[k]


def _cache_age(key: str) -> Optional[float]:
    """Return cache age in hours, or None if not cached."""
    if key in _cache:
        ts, _ = _cache[key]
        return (datetime.utcnow() - ts).total_seconds() / 3600
    return None


def _call_gpt(messages: list[dict], max_tokens: int = 300, temperature: float = 0.7) -> Optional[str]:
    """Make a single GPT-3.5-turbo call. Returns content string or None."""
    if not OPENAI_API_KEY:
        return None
    try:
        resp = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": MODEL,
                "messages": messages,
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
            timeout=15,
        )
        if resp.status_code == 200:
            return resp.json()["choices"][0]["message"]["content"].strip()
        else:
            print(f"[AI Brain] GPT error {resp.status_code}: {resp.text[:200]}")
            return None
    except Exception as e:
        print(f"[AI Brain] GPT call failed: {e}")
        return None


def classify_intent(query: str) -> dict:
    """
    Use GPT to classify user intent. Returns dict with:
    - intent: str (search, similar, compare, analyze, taste, tops, underground, trending, vibe, time_behavior, question)
    - entities: dict (artist, track, genre, etc.)
    - rewritten_query: str (clean search query for Spotify)
    """
    ck = _cache_key("intent", query)
    cached = _get_cached(ck)
    if cached:
        return cached

    prompt = """You are a music search intent classifier. Given a user query, return JSON with:
- "intent": one of [search, similar, compare, analyze, taste, tops, underground, trending, vibe, time_behavior, question]
- "entities": extract any artist names, track names, genres mentioned. Keys: "artist", "track", "genre" (all optional strings)
- "rewritten_query": clean version optimized for Spotify search (just the song/artist name, no filler words)
- "query_type": one of [artist_lookup, track_lookup, album_lookup, genre_discovery, mood_discovery, era_discovery, scene_discovery, recommendation, comparison, question, mixed]
- "routing": { "mode": one of [auto, tracks, artists, ask, discover, profiles, playlists], "skip_spotify": bool }
- "search_strategy": { "provider_queries": list of search strings for Spotify, "rag_queries": list of RAG search strings (for knowledge questions) }
- "filters": { "min_popularity": int or null, "max_popularity": int or null, "genres": list of genre strings, "moods": list of mood strings, "years": list of year ints, "era_label": string or null }
- "ui_target": one of [hero_answer, track_list, artist_grid, comparison_view, analysis_view, discovery_feed, default]

Intent definitions:
- search: looking for a specific song or artist
- similar: wants recommendations similar to an artist/song ("who sounds like X", "songs like X", "if I like X")
- compare: wants to compare two artists/songs/genres ("X vs Y")
- analyze: wants deep info about a specific track (BPM, key, energy, breakdown)
- taste: asking about their own listening habits/profile
- tops: wants their top tracks/artists
- underground: looking for hidden gems, underground artists
- trending: what's popular/hot right now
- vibe: searching by mood/energy/vibe ("chill songs", "hype tracks", "sad music")
- time_behavior: asking about when they listen
- question: general music knowledge question

Return ONLY valid JSON, no explanation."""

    result = _call_gpt([
        {"role": "system", "content": prompt},
        {"role": "user", "content": query},
    ], max_tokens=200, temperature=0.1)

    if result:
        try:
            # Strip markdown code fences if present
            clean = result.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
            parsed = json.loads(clean)
            _set_cache(ck, parsed)
            return parsed
        except json.JSONDecodeError:
            pass

    # Fallback to basic keyword matching
    return {"intent": "search", "entities": {}, "rewritten_query": query}


def artist_summary(name: str, genres: list[str], similar_names: list[str] = None) -> str:
    """Generate a musically literate artist summary."""
    ck = _cache_key("artist_summary", name)
    cached = _get_cached(ck)
    if cached:
        return cached.get("text", "")

    genre_str = ", ".join(genres[:5]) if genres else "contemporary"
    similar_str = ", ".join((similar_names or [])[:4])

    prompt = f"""Write a 2-3 sentence music-savvy summary of {name}'s sound and style.
Genres tagged: {genre_str}.
{f'Similar artists: {similar_str}.' if similar_str else ''}
Be specific about production style, vocal approach, and sonic signature. Write like a music journalist, not a Wikipedia article. No fluff."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music journalist who writes concise, insightful artist descriptions."},
        {"role": "user", "content": prompt},
    ], max_tokens=150, temperature=0.8)

    text = result or f"{name} operates in the {genre_str} space with a distinctive sonic identity."
    _set_cache(ck, {"text": text})
    return text


def similarity_explanation(source: str, targets: list[str], context: str = "") -> str:
    """Explain WHY these artists/tracks are similar."""
    ck = _cache_key("sim_explain", f"{source}::{','.join(targets[:5])}")
    cached = _get_cached(ck)
    if cached:
        return cached.get("text", "")

    target_str = ", ".join(targets[:6])
    prompt = f"""If someone likes {source}, explain in 2-3 sentences why they'd enjoy {target_str}.
{f'Context: {context}' if context else ''}
Focus on specific sonic/stylistic connections — production, flow, energy, mood. Be conversational and insightful."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music recommendation engine that explains sonic connections between artists."},
        {"role": "user", "content": prompt},
    ], max_tokens=150, temperature=0.8)

    text = result or f"If you enjoy {source}, these artists share similar sonic DNA."
    _set_cache(ck, {"text": text})
    return text


def answer_music_question(question: str, user_context: str = "") -> str:
    """Answer a general music knowledge question."""
    ck = _cache_key("question", question)
    cached = _get_cached(ck)
    if cached:
        return cached.get("text", "")

    prompt = f"""{question}

{f'User context: {user_context}' if user_context else ''}
Answer concisely (2-4 sentences). Be specific and musically knowledgeable."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music expert. Answer questions with specific, accurate music knowledge. Be concise."},
        {"role": "user", "content": prompt},
    ], max_tokens=200, temperature=0.7)

    text = result or "I'm not sure about that one. Try rephrasing your question."
    _set_cache(ck, {"text": text})
    return text


def generate_comparison_insight(a_name: str, b_name: str, comp_type: str = "artist",
                                 a_data: dict = None, b_data: dict = None) -> str:
    """Generate intelligent comparison narrative."""
    ck = _cache_key("compare", f"{a_name}::{b_name}::{comp_type}")
    cached = _get_cached(ck)
    if cached:
        return cached.get("text", "")

    context_parts = []
    if a_data:
        context_parts.append(f"{a_name}: genres={a_data.get('genres', [])}, popularity={a_data.get('popularity', '?')}")
    if b_data:
        context_parts.append(f"{b_name}: genres={b_data.get('genres', [])}, popularity={b_data.get('popularity', '?')}")

    prompt = f"""Compare {a_name} vs {b_name} ({comp_type} comparison).
{chr(10).join(context_parts) if context_parts else ''}
Write 3-4 sentences covering: what they share, where they diverge, and which listener would prefer which. Be specific about sound/style."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music critic writing concise, insightful comparisons."},
        {"role": "user", "content": prompt},
    ], max_tokens=200, temperature=0.8)

    text = result or f"Both {a_name} and {b_name} bring distinct qualities to the table."
    _set_cache(ck, {"text": text})
    return text


def enrich_vibe_search(vibe: str, user_genres: list[str] = None) -> dict:
    """Turn a vibe description into optimized Spotify search params."""
    ck = _cache_key("vibe", vibe)
    cached = _get_cached(ck)
    if cached:
        return cached

    user_genre_str = ", ".join((user_genres or [])[:5])

    prompt = f"""A user wants "{vibe}" music.
{f"Their usual genres: {user_genre_str}" if user_genre_str else ""}
Return JSON with:
- "search_queries": list of 2-3 Spotify search strings that would find this vibe (use artist names + genre tags)
- "description": one sentence describing this vibe
- "energy_range": [low, high] from 0-1
- "valence_range": [low, high] from 0-1

Return ONLY valid JSON."""

    result = _call_gpt([
        {"role": "system", "content": "You are a music search optimizer. Return only JSON."},
        {"role": "user", "content": prompt},
    ], max_tokens=200, temperature=0.3)

    if result:
        try:
            clean = result.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[-1].rsplit("```", 1)[0]
            parsed = json.loads(clean)
            _set_cache(ck, parsed)
            return parsed
        except json.JSONDecodeError:
            pass

    return {"search_queries": [vibe], "description": f"Tracks matching the '{vibe}' vibe", "energy_range": [0, 1], "valence_range": [0, 1]}
