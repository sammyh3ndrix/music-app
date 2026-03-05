from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, Upload, Like
from app.auth import get_current_user
import numpy as np

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


def compute_similarity(features_a: dict, features_b: dict) -> float:
    """Compute similarity score (0-100) between two feature sets."""
    if not features_a or not features_b:
        return 0.0

    score = 0.0
    weights_total = 0.0

    # BPM similarity (weight: 25)
    if "bpm" in features_a and "bpm" in features_b:
        bpm_diff = abs(features_a["bpm"] - features_b["bpm"])
        bpm_score = max(0, 100 - (bpm_diff * 2))  # 50 BPM diff = 0 score
        score += bpm_score * 25
        weights_total += 25

    # Key similarity (weight: 15)
    if "key" in features_a and "key" in features_b:
        key_score = 100 if features_a["key"] == features_b["key"] else 30
        score += key_score * 15
        weights_total += 15

    # Energy similarity (weight: 20)
    if "energy" in features_a and "energy" in features_b:
        energy_diff = abs(float(features_a["energy"]) - float(features_b["energy"]))
        energy_score = max(0, 100 - (energy_diff * 200))
        score += energy_score * 20
        weights_total += 20

    # Danceability (weight: 15)
    if "danceability" in features_a and "danceability" in features_b:
        dance_diff = abs(float(features_a["danceability"]) - float(features_b["danceability"]))
        dance_score = max(0, 100 - (dance_diff * 200))
        score += dance_score * 15
        weights_total += 15

    # Valence/mood (weight: 15)
    if "valence" in features_a and "valence" in features_b:
        val_diff = abs(float(features_a["valence"]) - float(features_b["valence"]))
        val_score = max(0, 100 - (val_diff * 200))
        score += val_score * 15
        weights_total += 15

    # Brightness/spectral centroid (weight: 10)
    if "brightness" in features_a and "brightness" in features_b:
        bright_a = float(features_a["brightness"])
        bright_b = float(features_b["brightness"])
        if max(bright_a, bright_b) > 0:
            bright_diff = abs(bright_a - bright_b) / max(bright_a, bright_b)
            bright_score = max(0, 100 - (bright_diff * 100))
        else:
            bright_score = 50
        score += bright_score * 10
        weights_total += 10

    # MFCC similarity (weight: 20) — timbral similarity
    if "mfccs" in features_a and "mfccs" in features_b:
        mfcc_a = np.array(features_a["mfccs"][:13])
        mfcc_b = np.array(features_b["mfccs"][:13])
        if len(mfcc_a) == len(mfcc_b) and len(mfcc_a) > 0:
            cos_sim = np.dot(mfcc_a, mfcc_b) / (np.linalg.norm(mfcc_a) * np.linalg.norm(mfcc_b) + 1e-8)
            mfcc_score = max(0, cos_sim * 100)
            score += mfcc_score * 20
            weights_total += 20

    if weights_total == 0:
        return 0.0

    return round(score / weights_total, 1)


def explain_similarity(features_a: dict, features_b: dict) -> list[str]:
    """Generate human-readable reasons why two tracks are similar."""
    reasons = []
    if not features_a or not features_b:
        return ["Insufficient data for comparison"]

    if "bpm" in features_a and "bpm" in features_b:
        diff = abs(features_a["bpm"] - features_b["bpm"])
        if diff < 5:
            reasons.append(f"Nearly identical tempo ({features_a['bpm']} vs {features_b['bpm']} BPM)")
        elif diff < 15:
            reasons.append(f"Similar tempo ({features_a['bpm']} vs {features_b['bpm']} BPM)")

    if "key" in features_a and "key" in features_b:
        if features_a["key"] == features_b["key"]:
            reasons.append(f"Same key ({features_a['key']})")

    if "energy" in features_a and "energy" in features_b:
        diff = abs(float(features_a["energy"]) - float(features_b["energy"]))
        if diff < 0.15:
            reasons.append("Similar energy level")

    if "valence" in features_a and "valence" in features_b:
        diff = abs(float(features_a["valence"]) - float(features_b["valence"]))
        if diff < 0.15:
            reasons.append("Similar mood/vibe")

    if "danceability" in features_a and "danceability" in features_b:
        diff = abs(float(features_a["danceability"]) - float(features_b["danceability"]))
        if diff < 0.15:
            reasons.append("Similar danceability")

    if not reasons:
        reasons.append("General audio profile similarity")

    return reasons


@router.get("/similar/track/{track_id}")
def similar_to_track(
    track_id: int,
    limit: int = Query(10, ge=1, le=50),
    max_popularity: int = Query(None, ge=0, le=100, description="Filter: max popularity (for underground discovery)"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Find tracks similar to a given track."""
    seed = db.query(Track).filter(Track.id == track_id).first()
    if not seed:
        raise HTTPException(status_code=404, detail="Track not found")
    if not seed.features:
        raise HTTPException(status_code=400, detail="Track has no audio features. Analyze it first.")

    # Get all other tracks with features
    query = db.query(Track).filter(Track.id != track_id, Track.features.isnot(None))
    if max_popularity is not None:
        query = query.filter((Track.popularity <= max_popularity) | (Track.popularity.is_(None)))
    candidates = query.all()

    results = []
    for track in candidates:
        sim_score = compute_similarity(seed.features, track.features)
        reasons = explain_similarity(seed.features, track.features)
        results.append({
            "track": {
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "popularity": track.popularity,
                "provider": track.provider,
                "preview_url": track.preview_url,
                "artwork_url": track.artwork_url,
            },
            "similarity_score": sim_score,
            "reasons": reasons,
        })

    results.sort(key=lambda x: x["similarity_score"], reverse=True)
    return {"seed_track": seed.title, "seed_artist": seed.artist, "results": results[:limit]}


@router.get("/similar/upload/{upload_id}")
def similar_to_upload(
    upload_id: int,
    limit: int = Query(10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Find tracks/uploads similar to a user upload."""
    seed = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not seed:
        raise HTTPException(status_code=404, detail="Upload not found")
    if not seed.features:
        raise HTTPException(status_code=400, detail="Upload not analyzed yet. Run /uploads/{id}/analyze first.")

    # Compare against all tracks
    tracks = db.query(Track).filter(Track.features.isnot(None)).all()
    results = []
    for track in tracks:
        sim_score = compute_similarity(seed.features, track.features)
        reasons = explain_similarity(seed.features, track.features)
        results.append({
            "track": {
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "popularity": track.popularity,
                "provider": track.provider,
            },
            "similarity_score": sim_score,
            "reasons": reasons,
        })

    # Also compare against other uploads
    uploads = db.query(Upload).filter(Upload.id != upload_id, Upload.features.isnot(None)).all()
    for up in uploads:
        sim_score = compute_similarity(seed.features, up.features)
        reasons = explain_similarity(seed.features, up.features)
        results.append({
            "upload": {
                "id": up.id,
                "title": up.title or up.original_name,
                "artist": up.artist or "Unknown",
            },
            "similarity_score": sim_score,
            "reasons": reasons,
        })

    results.sort(key=lambda x: x["similarity_score"], reverse=True)
    return {"seed": seed.title or seed.original_name, "results": results[:limit]}


@router.get("/for-you")
def for_you_recommendations(
    limit: int = Query(20, ge=1, le=50),
    max_popularity: int = Query(None, ge=0, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get personalized recommendations based on user's liked tracks."""
    likes = db.query(Like).filter(Like.user_id == user.id, Like.track_id.isnot(None)).all()
    if not likes:
        raise HTTPException(status_code=400, detail="Like some tracks first to get recommendations")

    liked_track_ids = [l.track_id for l in likes]
    liked_tracks = db.query(Track).filter(Track.id.in_(liked_track_ids), Track.features.isnot(None)).all()

    if not liked_tracks:
        raise HTTPException(status_code=400, detail="Your liked tracks have no audio features yet")

    # Average features of liked tracks to create a "taste profile"
    taste_profile = {}
    numeric_keys = ["bpm", "energy", "danceability", "valence", "acousticness", "speechiness", "loudness", "brightness"]
    for key in numeric_keys:
        values = [float(t.features.get(key, 0)) for t in liked_tracks if t.features and key in t.features]
        if values:
            taste_profile[key] = sum(values) / len(values)

    # Find MFCCs average
    mfcc_lists = [t.features.get("mfccs", []) for t in liked_tracks if t.features and "mfccs" in t.features]
    if mfcc_lists:
        mfcc_arr = np.array([m[:13] for m in mfcc_lists if len(m) >= 13])
        if len(mfcc_arr) > 0:
            taste_profile["mfccs"] = np.mean(mfcc_arr, axis=0).tolist()

    # Score all non-liked tracks
    query = db.query(Track).filter(~Track.id.in_(liked_track_ids), Track.features.isnot(None))
    if max_popularity is not None:
        query = query.filter((Track.popularity <= max_popularity) | (Track.popularity.is_(None)))
    candidates = query.all()

    results = []
    for track in candidates:
        sim_score = compute_similarity(taste_profile, track.features)
        reasons = explain_similarity(taste_profile, track.features)
        results.append({
            "track": {
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "popularity": track.popularity,
                "provider": track.provider,
                "preview_url": track.preview_url,
                "artwork_url": track.artwork_url,
            },
            "match_score": sim_score,
            "reasons": reasons,
        })

    results.sort(key=lambda x: x["match_score"], reverse=True)

    # --- Spotify recommendations API fallback when local results are thin ---
    if len(results) < limit and user.spotify_linked and user.spotify_access_token:
        try:
            import httpx as _hx
            # Use up to 5 liked Spotify track IDs as seeds
            seed_ids = []
            for lt in liked_tracks[:5]:
                if lt.provider == "spotify" and lt.provider_id:
                    seed_ids.append(lt.provider_id)
            if seed_ids:
                from app.routes.spotify import refresh_spotify_token
                headers = {"Authorization": f"Bearer {user.spotify_access_token}"}
                params = {"seed_tracks": ",".join(seed_ids[:5]), "limit": limit}
                if max_popularity is not None:
                    params["max_popularity"] = max_popularity
                resp = _hx.get(
                    "https://api.spotify.com/v1/recommendations",
                    headers=headers,
                    params=params,
                    timeout=10,
                )
                if resp.status_code == 401:
                    refresh_spotify_token(user, db)
                    headers = {"Authorization": f"Bearer {user.spotify_access_token}"}
                    resp = _hx.get("https://api.spotify.com/v1/recommendations", headers=headers, params=params, timeout=10)
                if resp.status_code == 200:
                    existing_ids = {r["track"].get("provider_id") or r["track"].get("id") for r in results}
                    for t in resp.json().get("tracks", []):
                        if t["id"] in existing_ids:
                            continue
                        existing_ids.add(t["id"])
                        results.append({
                            "track": {
                                "id": None,
                                "title": t["name"],
                                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                "album": t.get("album", {}).get("name"),
                                "popularity": t.get("popularity"),
                                "provider": "spotify",
                                "provider_id": t["id"],
                                "preview_url": t.get("preview_url"),
                                "artwork_url": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                            },
                            "match_score": 70.0,  # default score for Spotify recs
                            "reasons": ["Spotify recommendation based on your taste"],
                            "source": "spotify_api",
                        })
                        if len(results) >= limit:
                            break
        except Exception as e:
            print(f"[FOR-YOU] Spotify recs fallback error: {e}")

    return {"based_on": f"{len(liked_tracks)} liked tracks", "results": results[:limit]}


@router.get("/underground")
def discover_underground(
    seed_track_id: int = Query(None, description="Seed track to find similar underground artists"),
    max_popularity: int = Query(30, ge=0, le=100, description="Max popularity score (lower = more underground)"),
    limit: int = Query(10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Discover underground tracks similar to a seed track.
    Uses style-based artist discovery → top tracks pipeline.
    """
    import httpx

    if not seed_track_id:
        raise HTTPException(status_code=400, detail="Please select a seed track")

    seed = db.query(Track).filter(Track.id == seed_track_id).first()
    if not seed:
        raise HTTPException(status_code=400, detail="Seed track not found")

    seed_label = f"{seed.title} by {seed.artist}"

    if not user.spotify_access_token:
        raise HTTPException(status_code=400, detail="Please link your Spotify account first")

    # Refresh token if needed
    from app.routes.spotify import refresh_spotify_token
    headers = {"Authorization": f"Bearer {user.spotify_access_token}"}
    test = httpx.get("https://api.spotify.com/v1/me", headers=headers, timeout=5)
    if test.status_code == 401:
        if not refresh_spotify_token(user, db):
            raise HTTPException(status_code=400, detail="Spotify token expired. Please re-authenticate.")
        headers = {"Authorization": f"Bearer {user.spotify_access_token}"}

    # Step 1: Get seed artist info
    seed_artist_name = seed.artist.split(",")[0].strip() if seed.artist else ""
    seed_artist_id = None
    seed_genres = []
    seed_artist_pop = 50

    if seed.provider == "spotify" and seed.provider_id:
        track_resp = httpx.get(f"https://api.spotify.com/v1/tracks/{seed.provider_id}", headers=headers, timeout=10)
        if track_resp.status_code == 200:
            td = track_resp.json()
            if td.get("artists"):
                seed_artist_id = td["artists"][0]["id"]
                artist_resp = httpx.get(f"https://api.spotify.com/v1/artists/{seed_artist_id}", headers=headers, timeout=10)
                if artist_resp.status_code == 200:
                    ad = artist_resp.json()
                    seed_genres = ad.get("genres", [])
                    seed_artist_pop = ad.get("popularity", 50)

    # Step 2: Build style queries
    # Known style mappings for popular artists with no/few Spotify genres
    STYLE_MAP = {
        "don toliver": ["trap soul", "melodic trap", "houston rap", "psychedelic trap"],
        "lil uzi vert": ["melodic rap", "rage rap", "plugg", "hyperpop rap"],
        "travis scott": ["psychedelic trap", "dark trap", "houston rap", "ambient trap"],
        "playboi carti": ["rage rap", "plugg", "experimental hip hop", "opium rap"],
        "drake": ["toronto rap", "r&b rap", "melodic rap", "afrobeats fusion"],
        "the weeknd": ["dark r&b", "alternative r&b", "synth pop", "new wave"],
        "future": ["trap", "atlanta trap", "dirty south", "melodic trap"],
        "young thug": ["melodic trap", "atlanta rap", "experimental trap"],
        "destroy lonely": ["rage rap", "opium rap", "underground trap", "plugg"],
        "sofaygo": ["rage rap", "hyperpop rap", "melodic rap", "plugg"],
        "frank ocean": ["alternative r&b", "neo soul", "art pop", "experimental r&b"],
        "rod wave": ["emo rap", "melodic rap", "soul trap", "pain music"],
        "a$ap rocky": ["cloud rap", "east coast hip hop", "psychedelic rap", "fashion rap"],
        "kendrick lamar": ["conscious hip hop", "west coast hip hop", "jazz rap"],
        "21 savage": ["atlanta trap", "dark trap", "street rap"],
        "metro boomin": ["dark trap", "atlanta production", "trap"],
        "lil baby": ["atlanta rap", "trap", "melodic trap", "street rap"],
        "gunna": ["melodic trap", "drip rap", "atlanta rap"],
        "tyler, the creator": ["alternative hip hop", "neo soul", "jazz rap", "art rap"],
        "sza": ["alternative r&b", "neo soul", "indie r&b"],
        "steve lacy": ["indie r&b", "bedroom pop", "funk", "psychedelic soul"],
        "daniel caesar": ["alternative r&b", "neo soul", "gospel r&b"],
        "yeat": ["rage rap", "pluggnb", "hyperpop rap", "experimental trap"],
        "ken carson": ["rage rap", "opium rap", "underground trap"],
        "summer walker": ["r&b", "dark r&b", "soul", "trap soul"],
        "bryson tiller": ["trap soul", "r&b", "melodic rap"],
        "partynextdoor": ["dark r&b", "toronto r&b", "moody r&b"],
        "juice wrld": ["emo rap", "melodic rap", "sad rap", "pop rap"],
        "xxxtentacion": ["emo rap", "lo-fi rap", "screamo rap"],
        "nba youngboy": ["louisiana rap", "street rap", "melodic rap", "pain music"],
        "lil durk": ["chicago drill", "melodic rap", "street rap"],
        "polo g": ["chicago rap", "melodic rap", "piano rap"],
    }

    style_queries = list(seed_genres)
    artist_lower = seed_artist_name.lower()
    if artist_lower in STYLE_MAP:
        style_queries.extend(STYLE_MAP[artist_lower])

    if not style_queries:
        # Fallback: derive from common hip-hop/r&b terms
        style_queries = ["melodic rap", "underground hip hop", "trap", "alternative r&b"]

    # Deduplicate
    style_queries = list(dict.fromkeys(style_queries))
    print(f"[UNDERGROUND] Seed: {seed_label} | Styles: {style_queries[:6]}")

    # Step 3: Find underground artists by searching each style
    found_artists = {}
    for style in style_queries[:6]:
        resp = httpx.get("https://api.spotify.com/v1/search", headers=headers, params={
            "q": style, "type": "artist", "limit": 20,
        }, timeout=10)
        if resp.status_code == 200:
            for a in resp.json().get("artists", {}).get("items", []):
                if a["popularity"] <= max_popularity and a["id"] != seed_artist_id:
                    if a["id"] not in found_artists:
                        found_artists[a["id"]] = {
                            "data": a,
                            "matched_style": style,
                            "genres": set(a.get("genres", [])),
                        }

    print(f"[UNDERGROUND] Found {len(found_artists)} underground artists")

    # Step 4: Get top tracks from found artists
    seen_track_ids = set()
    if seed.provider_id:
        seen_track_ids.add(seed.provider_id)

    candidates = []
    for artist_info in sorted(found_artists.values(), key=lambda x: x["data"]["popularity"], reverse=True)[:20]:
        a = artist_info["data"]
        resp = httpx.get(f"https://api.spotify.com/v1/artists/{a['id']}/top-tracks", headers=headers, timeout=10)
        if resp.status_code == 200:
            for t in resp.json().get("tracks", []):
                tid = t.get("id")
                if not tid or tid in seen_track_ids:
                    continue
                if t.get("popularity", 50) > max_popularity:
                    continue
                seen_track_ids.add(tid)
                candidates.append({
                    "track_data": t,
                    "source_artist": a,
                    "matched_style": artist_info["matched_style"],
                    "artist_genres": artist_info["genres"],
                })

    print(f"[UNDERGROUND] Collected {len(candidates)} candidate tracks")

    # Pull cached audio features from local DB for candidate spotify tracks (if available)
    candidate_provider_ids = [c["track_data"].get("id") for c in candidates if c["track_data"].get("id")]
    feature_rows = db.query(Track).filter(
        Track.provider == "spotify",
        Track.provider_id.in_(candidate_provider_ids),
        Track.features.isnot(None),
    ).all()

    features_by_provider_id = {}
    for fr in feature_rows:
        feats = fr.features
        if isinstance(feats, str):
            try:
                import json as _json
                feats = _json.loads(feats)
            except Exception:
                feats = None
        if isinstance(feats, dict):
            features_by_provider_id[fr.provider_id] = feats

    # Step 5: Score candidates
    seed_genre_set = set(style_queries)  # Use style queries as our "genre" reference
    seed_genre_words = set()
    for g in style_queries:
        seed_genre_words.update(g.lower().split())
    seed_genre_words -= {"music", "new", "contemporary", "modern"}

    results = []
    for cand in candidates:
        t = cand["track_data"]
        pop = t.get("popularity", 50)
        source_artist = cand["source_artist"]
        matched_style = cand["matched_style"]
        artist_genres = cand["artist_genres"]

        score = 0.0
        reasons = []

        # Style match bonus (up to 35 points)
        # Track was found via an artist who matched a style query
        score += 30
        reasons.append(f"Style: {matched_style}")

        # Genre overlap with seed styles (up to 25 points)
        genre_overlap = seed_genre_set & artist_genres
        if genre_overlap:
            score += min(25, len(genre_overlap) * 10)
        else:
            # Fuzzy: check word overlap
            track_genre_words = set()
            for g in artist_genres:
                track_genre_words.update(g.lower().split())
            word_overlap = seed_genre_words & track_genre_words
            if word_overlap:
                score += min(15, len(word_overlap) * 6)
                reasons.append(f"Related: {', '.join(list(word_overlap)[:2])}")

        # Artist popularity proximity to seed artist (up to 15 points)
        # Underground artists closer to the seed's level are more relevant
        art_pop_diff = abs(source_artist["popularity"] - seed_artist_pop)
        if art_pop_diff < 40:
            score += max(0, 15 - art_pop_diff * 0.375)

        # Duration similarity (up to 5 points)
        if t.get("duration_ms") and seed.duration_ms:
            dur_diff = abs(t["duration_ms"] - seed.duration_ms) / 1000
            if dur_diff < 45:
                score += max(0, 5 - dur_diff * 0.11)

        # Underground bonus (up to 10 points)
        if pop < 5:
            score += 10
        elif pop < 15:
            score += 7
        elif pop < 25:
            score += 4

        # Collaboration check: if track features seed artist
        track_artist_names = set(a.get("name", "").lower() for a in t.get("artists", []))
        if seed_artist_name.lower() in track_artist_names:
            score += 15
            reasons.append("Features seed artist")

        score = round(min(100, score), 1)

        artwork = None
        if t.get("album", {}).get("images"):
            artwork = t["album"]["images"][0]["url"]

        feat = features_by_provider_id.get(t.get("id"), {})
        bpm = feat.get("bpm") or feat.get("tempo")
        key_val = feat.get("key")
        energy_val = feat.get("energy")

        results.append({
            "track": {
                "id": None,
                "title": t["name"],
                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                "album": t.get("album", {}).get("name"),
                "popularity": pop,
                "provider": "spotify",
                "provider_id": t["id"],
                "preview_url": t.get("preview_url"),
                "artwork_url": artwork,
                "bpm": bpm,
                "key": key_val,
                "energy": energy_val,
            },
            "similarity_score": score,
            "reasons": reasons,
            "underground_tag": "🕳️ Deep Underground" if pop < 5 else ("💎 Hidden Gem" if pop < 15 else "🔥 Rising"),
        })

    results.sort(key=lambda x: x["similarity_score"], reverse=True)

    return {
        "based_on": seed_label,
        "max_popularity": max_popularity,
        "found": len(results),
        "results": results[:limit],
    }
