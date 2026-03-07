"""Discovery domain handlers — discover, recommendations, similar artists, underground.

Extracted from ask_music.py for modularity.
"""
from fastapi import APIRouter

router = APIRouter()


def handle_underground(q, q_lower, user, db, llm_intent, *, spotify_headers_fn, save_return_fn):
    """Underground / hidden gem discovery using GPT + Spotify search."""
    import httpx
    headers = spotify_headers_fn(user, db)
    if headers:
        try:
            top_resp = httpx.get("https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=10", headers=headers, timeout=10)
            taste_context = ""
            if top_resp.status_code == 200:
                items = top_resp.json().get("items", [])
                top_names = [a["name"] for a in items[:8]]
                genres = set()
                for a in items:
                    for g in a.get("genres", [])[:2]:
                        genres.add(g)
                taste_context = f"User listens to: {', '.join(top_names)}. Genres: {', '.join(list(genres)[:6])}."

            from app.ai_brain import _call_gpt, _get_cached, _set_cache
            cache_key = f"underground_{hash(taste_context) % 10000}"
            cached = _get_cached(cache_key, ttl=3600 * 8)
            if cached:
                gpt_artists = cached
            else:
                prompt = f"""You are a music discovery expert who specializes in underground and emerging artists.
{taste_context if taste_context else "User likes hip-hop, rap, and R&B."}

Suggest 15 underground/emerging artists and one standout track each. Requirements:
- Artists should have less than 500K monthly Spotify listeners
- Mix of up-and-coming talent across related genres
- Include some truly obscure picks alongside slightly more known underground artists
- NO mainstream artists (no one with over 1M listeners)

Return as a JSON array: [{{"artist": "name", "track": "song title", "why": "1 sentence why they're worth discovering"}}]
Only return the JSON array, nothing else."""
                gpt_resp = _call_gpt([{"role": "user", "content": prompt}], max_tokens=800, temperature=1.0)
                try:
                    import json
                    gpt_artists = json.loads(gpt_resp.strip().strip("```json").strip("```"))
                except Exception:
                    gpt_artists = []
                if gpt_artists:
                    _set_cache(cache_key, gpt_artists)

            results_list = []
            seen_ids = set()
            for item in (gpt_artists or [])[:15]:
                try:
                    sq = f"{item['track']} {item['artist']}"
                    sr = httpx.get("https://api.spotify.com/v1/search",
                        params={"q": sq, "type": "track", "limit": 1},
                        headers=headers, timeout=8)
                    if sr.status_code == 200:
                        tracks = sr.json().get("tracks", {}).get("items", [])
                        if tracks:
                            t = tracks[0]
                            sid = t["id"]
                            if sid in seen_ids:
                                continue
                            seen_ids.add(sid)
                            pop = t.get("popularity", 100)
                            if pop <= 55:
                                results_list.append({
                                    "name": t["name"],
                                    "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                    "spotify_id": sid,
                                    "popularity": pop,
                                    "image": t["album"]["images"][0]["url"] if t.get("album", {}).get("images") else None,
                                    "album": t.get("album", {}).get("name"),
                                    "why": item.get("why", ""),
                                })
                except Exception:
                    continue

            if results_list:
                return save_return_fn(user.id, {
                    "intent": "underground",
                    "answer": f"Found {len(results_list)} underground tracks tailored to your taste. These are emerging artists worth discovering.",
                    "results": results_list[:12],
                }, llm_intent)
        except Exception as e:
            print(f"[UNDERGROUND] Error: {e}")
    return save_return_fn(user.id, {
        "intent": "underground",
        "answer": "Connect Spotify to discover underground artists based on your taste.",
    }, llm_intent)


def handle_similar_artists(q, q_lower, user, db, llm_intent, intent_hint, *, spotify_headers_fn, similar_fn, sound_summary_fn, extract_fn, find_fn, search_save_fn, save_return_fn, not_found_fn, spotify_client_id, spotify_client_secret):
    """Similar / recommendations handler - artist-like mode or track-seeded."""
    import httpx
    headers = spotify_headers_fn(user, db)

    artist_like_mode = intent_hint == "similar_artists" or any(p in q_lower for p in ["who sounds like", "artists like", "artist like", "sounds like", "similar artist", "similar artists"])

    if not headers:
        try:
            import base64
            _creds = f"{spotify_client_id}:{spotify_client_secret}"
            _b64 = base64.b64encode(_creds.encode()).decode()
            _tok_resp = httpx.post("https://accounts.spotify.com/api/token", data={"grant_type": "client_credentials"}, headers={"Authorization": f"Basic {_b64}"}, timeout=10)
            if _tok_resp.status_code == 200:
                _cc_token = _tok_resp.json().get("access_token")
                if _cc_token:
                    headers = {"Authorization": f"Bearer {_cc_token}"}
        except Exception:
            pass

    if artist_like_mode and headers:
        artist_name = q
        for p in ["who sounds like", "artists like", "artist like", "sounds like"]:
            artist_name = artist_name.lower().replace(p, "")
        artist_name = artist_name.replace("?", "").strip().title()

        base_genres = []
        try:
            s = httpx.get("https://api.spotify.com/v1/search", headers=headers, params={"q": artist_name, "type": "artist", "limit": 1}, timeout=10)
            if s.status_code == 200:
                items = s.json().get("artists", {}).get("items", [])
                if items:
                    base_genres = (items[0].get("genres") or [])[:4]
                    artist_name = items[0].get("name") or artist_name
        except Exception:
            pass

        similar_artists = similar_fn(artist_name, user, db, limit=30)
        genre_pool = list(base_genres)
        for a in similar_artists[:6]:
            genre_pool.extend(a.get("genres", []))
        summary = sound_summary_fn(artist_name, genre_pool)

        _sim_tracks = []
        try:
            _s_search = httpx.get("https://api.spotify.com/v1/search", headers=headers, params={"q": artist_name, "type": "track", "limit": 12}, timeout=10)
            if _s_search.status_code == 200:
                _sim_tracks = _s_search.json().get("tracks", {}).get("items", [])
        except Exception:
            pass
        return save_return_fn(user.id, {
            "intent": "similar_artists",
            "answer": f"{summary} Artists in a similar lane are listed below.",
            "query_artist": artist_name,
            "similar_artists": similar_artists,
            "spotify_results": _sim_tracks,
            "results": [],
            "confidence": 94 if similar_artists else 78,
        }, llm_intent)

    # Fallback to track-seeded similarity
    song_name = extract_fn(q_lower, ["similar to", "sounds like", "like", "vibe like", "recommend based on"])
    track = find_fn(song_name, db) or search_save_fn(song_name, user, db)
    if track:
        base_artist = (track.artist or "").split(",")[0].strip()
        similar_artists = similar_fn(base_artist, user, db, limit=30)
        genre_pool = []
        for a in similar_artists[:4]:
            genre_pool.extend(a.get("genres", []))
        summary = sound_summary_fn(base_artist, genre_pool)

        _rel_tracks = []
        try:
            _rel_q = f"{track.title} {track.artist}"
            _rel_search = httpx.get("https://api.spotify.com/v1/search", headers=headers, params={"q": _rel_q, "type": "track", "limit": 12}, timeout=10)
            if _rel_search.status_code == 200:
                _rel_tracks = _rel_search.json().get("tracks", {}).get("items", [])
        except Exception:
            pass
        return save_return_fn(user.id, {
            "intent": "similar",
            "answer": f"{summary} I also pulled similar artists and tracks in the same lane.",
            "action": f"GET /recommendations/similar/track/{track.id}",
            "track": {"id": track.id, "title": track.title, "artist": track.artist},
            "similar_artists": similar_artists,
            "spotify_results": _rel_tracks,
            "confidence": 92,
        }, llm_intent)
    return not_found_fn(song_name, user.id, llm_intent)
