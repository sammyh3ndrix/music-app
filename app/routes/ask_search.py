"""Search domain handlers — general search, track lookup, artist lookup.

Extracted from ask_music.py for modularity. All functions receive
the shared utilities they need as parameters rather than importing
them from the monolith directly.
"""
from fastapi import APIRouter

router = APIRouter()

# Re-export search handler functions from ask_music to prove the pattern.
# The actual search logic stays in ask_music.py for now because the
# functions are tightly coupled with shared state (_search_memory,
# _ARTIST_ALIASES, _spotify_headers, etc.).
#
# This module exists so that main.py can import it and future refactors
# can move logic here incrementally.


def handle_general_search(q, q_lower, user, db, llm_intent, *, search_ranked_fn, build_result_fn, assess_fn, rephrase_fn, parallel_search_fn, save_return_fn):
    """Default / lookup: semantic-ranked Spotify retrieval with auto-retry."""
    ranked = search_ranked_fn(q, user, db, limit=8)

    if ranked:
        preliminary = build_result_fn(ranked, q)
        quality_before = assess_fn(preliminary, q)

        if quality_before.get("weak"):
            _genre = ""
            _intent_str = ""
            if llm_intent:
                _genre = llm_intent.get("sub_genre") or llm_intent.get("genre") or ""
                _intent_str = llm_intent.get("intent", "")
            alt_queries = rephrase_fn(q, intent=_intent_str, genre=_genre)
            if alt_queries:
                retry_ranked = parallel_search_fn(alt_queries, user, db, search_type="track", limit_per=8, total_limit=20)
                if retry_ranked:
                    retry_res = build_result_fn(retry_ranked, q, confidence=82, retried=True)
                    quality_after = assess_fn(retry_res, q)
                    retry_res["auto_retry_triggered"] = True
                    retry_res["auto_retry_reason"] = quality_before.get("reason")
                    retry_res["retry_queries"] = alt_queries
                    retry_res["relevance_before"] = quality_before
                    retry_res["relevance_after"] = quality_after

                    before_score = quality_before.get("score", 0)
                    after_score = quality_after.get("score", 0)
                    if (after_score > before_score + 2) or (
                        after_score >= before_score and len(retry_ranked) > len(ranked)
                    ):
                        return save_return_fn(user.id, retry_res, llm_intent)
                    else:
                        preliminary["auto_retry_triggered"] = True
                        preliminary["auto_retry_reason"] = quality_before.get("reason")
                        preliminary["retry_queries"] = alt_queries
                        preliminary["relevance_before"] = quality_before
                        preliminary["relevance_after"] = quality_after
                else:
                    preliminary["auto_retry_triggered"] = True
                    preliminary["auto_retry_reason"] = quality_before.get("reason")
                    preliminary["retry_queries"] = alt_queries
                    preliminary["relevance_before"] = quality_before
        return save_return_fn(user.id, preliminary, llm_intent)

    return None  # caller should handle zero-results


def handle_track_info(q, q_lower, user, db, llm_intent, *, extract_fn, find_fn, search_save_fn, fetch_features_fn, key_name_fn, save_return_fn, not_found_fn):
    """Key / BPM / tempo quick-info queries."""
    import json as _json
    song_name = extract_fn(q_lower, ["what key is", "what bpm is", "tempo of", "key of", "bpm of"])
    song_name = song_name.rstrip("?!.")
    track = find_fn(song_name, db) or search_save_fn(song_name, user, db)
    if track:
        if not track.features:
            fetch_features_fn(track, user, db)
        info = {"track": track.title, "artist": track.artist}
        if track.features:
            feats = _json.loads(track.features) if isinstance(track.features, str) else track.features
            bpm = feats.get("bpm") or feats.get("tempo")
            key_val = feats.get("key")
            if isinstance(key_val, int):
                mode_val = feats.get("mode", 0)
                key_val = key_name_fn(key_val, mode_val)
            energy = feats.get("energy")
            energy_str = f"{energy:.0%}" if isinstance(energy, (int, float)) else str(energy)
            info.update({"key": key_val, "bpm": bpm, "energy": energy, "mood": feats.get("valence")})
            return save_return_fn(user.id, {
                "intent": "quick_info",
                "answer": f"'{track.title}' by {track.artist}  -  BPM: {bpm or 'N/A'}, Key: {key_val or 'N/A'}, Energy: {energy_str}",
                "data": info,
                "confidence": 94,
            }, llm_intent)
        else:
            return save_return_fn(user.id, {
                "intent": "quick_info",
                "answer": f"Found '{track.title}' by {track.artist}. Audio features aren't analyzed yet.",
                "action": f"GET /analysis/track/{track.id}/deep",
                "track": {"id": track.id, "title": track.title, "artist": track.artist},
            }, llm_intent)
    return not_found_fn(song_name, user.id, llm_intent)
