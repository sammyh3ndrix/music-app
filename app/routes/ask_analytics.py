"""Analytics domain handlers — deep_analysis, taste_profile, top_tracks, top_artists, time_behavior.

Extracted from ask_music.py for modularity.
"""
from fastapi import APIRouter

router = APIRouter()


def handle_deep_analysis(q, q_lower, user, db, llm_intent, *, extract_fn, find_fn, search_save_fn, fetch_features_fn, deep_analysis_fn, save_return_fn, not_found_fn):
    """Advanced stats / deep analysis for a song."""
    import json as _json
    song_name = extract_fn(q_lower, ["stats for", "analyze", "details for", "info about", "info on", "breakdown of", "breakdown"])
    song_name = song_name.rstrip("?!.")
    track = find_fn(song_name, db) or search_save_fn(song_name, user, db)
    if track:
        if not track.features:
            fetch_features_fn(track, user, db)
        try:
            analysis = deep_analysis_fn(track.id, user, db)

            ai_narrative = ""
            try:
                _sections = analysis.get("sections", {})
                _raw = analysis.get("raw_features", {})
                _trait_lines = []
                for fld, label in [("bpm", "BPM"), ("energy", "Energy"), ("valence", "Valence"),
                                   ("danceability", "Danceability"), ("acousticness", "Acousticness"),
                                   ("speechiness", "Speechiness")]:
                    v = _raw.get(fld)
                    if v is not None:
                        if fld == "bpm":
                            _trait_lines.append(f"{label}: {round(float(v))}")
                        else:
                            _trait_lines.append(f"{label}: {round(float(v)*100)}%")

                _key = _sections.get("tonal_properties", {}).get("data", {}).get("key", "")
                _mood = _sections.get("mood_and_emotion", {}).get("data", {}).get("mood_label", "")
                if _key: _trait_lines.append(f"Key: {_key}")
                if _mood: _trait_lines.append(f"Mood: {_mood}")

                _trait_block = ", ".join(_trait_lines) if _trait_lines else "limited audio data available"
                _pop = track.popularity or 0
                _dur = track.duration_ms or 0

                _narrative_prompt = (
                    f"You are a music critic and producer writing a short, vivid analysis of a specific song. "
                    f"Write 3-5 sentences about \"{track.title}\" by {track.artist}. "
                    f"Album: {track.album or 'Unknown'}. Popularity: {_pop}/100. Duration: {round(_dur/1000)}s.\n"
                    f"Audio profile: {_trait_block}\n\n"
                    f"Rules:\n"
                    f"- Tell a SHORT STORY about what makes this track tick.\n"
                    f"- Reference the actual sound, production choices, and how the numbers translate to what you HEAR.\n"
                    f"- Do NOT list stats. Translate them into musical language.\n"
                    f"- Be opinionated. No quotation marks. No bullet points."
                )
                import openai as _oai
                _client = _oai.OpenAI()
                _resp = _client.chat.completions.create(
                    model="gpt-4o", messages=[{"role": "user", "content": _narrative_prompt}],
                    max_tokens=300, temperature=0.85,
                )
                ai_narrative = _resp.choices[0].message.content.strip()
            except Exception as _err:
                print(f"[AI NARRATIVE] Failed for {track.title}: {_err}")

            return save_return_fn(user.id, {
                "intent": "deep_analysis",
                "answer": ai_narrative or f"Full breakdown of '{track.title}' by {track.artist}",
                "ai_response": ai_narrative,
                "track": analysis.get("track"),
                "sections": analysis.get("sections"),
                "radar_overview": analysis.get("radar_overview"),
                "raw_features": analysis.get("raw_features"),
            }, llm_intent)
        except Exception:
            return save_return_fn(user.id, {
                "intent": "deep_analysis",
                "answer": f"Found '{track.title}' by {track.artist} but audio features aren't analyzed yet.",
                "track": {"id": track.id, "title": track.title, "artist": track.artist},
            }, llm_intent)
    return not_found_fn(song_name, user.id, llm_intent)


def handle_taste_profile(q, q_lower, user, db, llm_intent, *, spotify_headers_fn, save_return_fn):
    """Genre / taste questions."""
    import httpx
    headers = spotify_headers_fn(user, db)
    if headers:
        try:
            resp = httpx.get("https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=20", headers=headers, timeout=10)
            if resp.status_code == 200:
                artists = resp.json().get("items", [])
                genre_counts = {}
                top_artists = []
                for a in artists[:10]:
                    top_artists.append({"name": a["name"], "image": a["images"][0]["url"] if a.get("images") else None, "popularity": a.get("popularity")})
                    for g in a.get("genres", []):
                        genre_counts[g] = genre_counts.get(g, 0) + 1
                sorted_genres = sorted(genre_counts.items(), key=lambda x: x[1], reverse=True)[:8]
                total = sum(c for _, c in sorted_genres)
                genre_breakdown = [{"genre": g, "percentage": round(c / total * 100)} for g, c in sorted_genres]
                top_genre = sorted_genres[0][0] if sorted_genres else "Unknown"
                summary = f"Your music taste is dominated by {top_genre}. "
                if len(sorted_genres) > 1:
                    summary += f"You also heavily lean into {sorted_genres[1][0]}"
                    if len(sorted_genres) > 2:
                        summary += f" and {sorted_genres[2][0]}"
                    summary += ". "
                summary += f"Your top artists include {', '.join(a['name'] for a in top_artists[:5])}."

                top_tracks = []
                tracks_resp = httpx.get("https://api.spotify.com/v1/me/top/tracks?time_range=medium_term&limit=5", headers=headers, timeout=10)
                if tracks_resp.status_code == 200:
                    for t in tracks_resp.json().get("items", []):
                        top_tracks.append({
                            "name": t["name"],
                            "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                            "image": t["album"]["images"][0]["url"] if t.get("album", {}).get("images") else None,
                            "spotify_id": t["id"],
                            "popularity": t.get("popularity"),
                            "section": "Your Top Tracks",
                        })

                rec_tracks = []
                if top_tracks:
                    seed_ids = [t["spotify_id"] for t in top_tracks[:2]]
                    seed_artist_ids = [a["id"] for a in artists[:3]]
                    rec_resp = httpx.get("https://api.spotify.com/v1/recommendations", headers=headers, params={
                        "seed_tracks": ",".join(seed_ids),
                        "seed_artists": ",".join(seed_artist_ids[:1]),
                        "limit": 5,
                    }, timeout=10)
                    if rec_resp.status_code == 200:
                        for t in rec_resp.json().get("tracks", []):
                            rec_tracks.append({
                                "name": t["name"],
                                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                "image": t["album"]["images"][0]["url"] if t.get("album", {}).get("images") else None,
                                "spotify_id": t["id"],
                                "popularity": t.get("popularity"),
                                "section": "Recommended For You",
                            })

                return save_return_fn(user.id, {
                    "intent": "taste_profile",
                    "answer": summary,
                    "genre_breakdown": genre_breakdown,
                    "top_artists": top_artists,
                    "top_tracks": top_tracks,
                    "recommended_tracks": rec_tracks,
                }, llm_intent)
        except Exception:
            pass
    return save_return_fn(user.id, {
        "intent": "taste_profile",
        "answer": "Connect Spotify to see your taste profile.",
    }, llm_intent)


def handle_top_tracks_artists(q, q_lower, user, db, *, spotify_headers_fn):
    """Top artists/tracks handler."""
    import httpx
    headers = spotify_headers_fn(user, db)
    if headers:
        try:
            if "track" in q_lower or "song" in q_lower:
                resp = httpx.get("https://api.spotify.com/v1/me/top/tracks?time_range=medium_term&limit=10", headers=headers, timeout=10)
                if resp.status_code == 200:
                    items = resp.json().get("items", [])
                    tracks_list = [{"name": t["name"], "artist": ", ".join(a["name"] for a in t.get("artists", [])), "image": t["album"]["images"][0]["url"] if t.get("album", {}).get("images") else None, "spotify_id": t["id"], "popularity": t.get("popularity")} for t in items]
                    return {"intent": "top_tracks", "answer": f"Here are your top {len(tracks_list)} tracks over the last 6 months", "results": tracks_list}
            else:
                resp = httpx.get("https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=10", headers=headers, timeout=10)
                if resp.status_code == 200:
                    items = resp.json().get("items", [])
                    artists_list = [{"name": a["name"], "image": a["images"][0]["url"] if a.get("images") else None, "genres": a.get("genres", [])[:3], "popularity": a.get("popularity")} for a in items]
                    return {"intent": "top_artists", "answer": f"Here are your top {len(artists_list)} artists over the last 6 months", "results": artists_list}
        except Exception:
            pass
    return {"intent": "top_tracks", "answer": "Connect Spotify to see your top tracks and artists."}
