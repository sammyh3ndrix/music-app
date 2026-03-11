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

    # ── Enforce max 2 tracks per artist ──
    artist_track_count: dict[str, int] = {}
    deduped_candidates = []
    for cand in candidates:
        aid = cand["source_artist"]["id"]
        artist_track_count[aid] = artist_track_count.get(aid, 0) + 1
        if artist_track_count[aid] <= 2:
            deduped_candidates.append(cand)
    candidates = deduped_candidates
    print(f"[UNDERGROUND] After 2-per-artist cap: {len(candidates)} candidates")

    # ── Pull audio features ──
    # 1) Check local DB cache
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

    # 2) Fetch missing features from Spotify API in batches of 100
    missing_ids = [pid for pid in candidate_provider_ids if pid and pid not in features_by_provider_id]
    for batch_start in range(0, len(missing_ids), 100):
        batch = missing_ids[batch_start:batch_start + 100]
        try:
            af_resp = httpx.get("https://api.spotify.com/v1/audio-features", headers=headers,
                                params={"ids": ",".join(batch)}, timeout=15)
            if af_resp.status_code == 200:
                for af in (af_resp.json().get("audio_features") or []):
                    if af and af.get("id"):
                        features_by_provider_id[af["id"]] = {
                            "tempo": af.get("tempo"),
                            "bpm": af.get("tempo"),
                            "key": af.get("key"),
                            "mode": af.get("mode"),  # 1 = major, 0 = minor
                            "energy": af.get("energy"),
                            "valence": af.get("valence"),
                            "danceability": af.get("danceability"),
                            "acousticness": af.get("acousticness"),
                            "instrumentalness": af.get("instrumentalness"),
                            "loudness": af.get("loudness"),
                        }
        except Exception as e:
            print(f"[UNDERGROUND] Audio features batch fetch error: {e}")

    # 3) Get seed track features
    seed_features = {}
    if seed.features:
        sf = seed.features
        if isinstance(sf, str):
            try:
                import json as _json
                sf = _json.loads(sf)
            except Exception:
                sf = {}
        if isinstance(sf, dict):
            seed_features = sf
    # Fallback: fetch from Spotify if missing
    if not seed_features and seed.provider == "spotify" and seed.provider_id:
        try:
            sf_resp = httpx.get(f"https://api.spotify.com/v1/audio-features/{seed.provider_id}",
                                headers=headers, timeout=10)
            if sf_resp.status_code == 200:
                af = sf_resp.json()
                seed_features = {
                    "tempo": af.get("tempo"), "bpm": af.get("tempo"),
                    "key": af.get("key"), "mode": af.get("mode"),
                    "energy": af.get("energy"), "valence": af.get("valence"),
                    "danceability": af.get("danceability"), "acousticness": af.get("acousticness"),
                    "instrumentalness": af.get("instrumentalness"), "loudness": af.get("loudness"),
                }
        except Exception:
            pass

    seed_bpm = seed_features.get("bpm") or seed_features.get("tempo")
    seed_key = seed_features.get("key")
    seed_mode = seed_features.get("mode")
    seed_energy = seed_features.get("energy")
    seed_valence = seed_features.get("valence")
    seed_danceability = seed_features.get("danceability")

    # ── Helpers ──

    # Circle of fifths key distance (0-6, wraps around 12 pitch classes)
    def key_distance(k1, k2):
        if k1 is None or k2 is None:
            return None
        # Map pitch class to position on circle of fifths
        # C=0,G=1,D=2,A=3,E=4,B=5,F#=6,Db=7,Ab=8,Eb=9,Bb=10,F=11
        COF = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5]
        pos1, pos2 = COF[k1 % 12], COF[k2 % 12]
        dist = abs(pos1 - pos2)
        return min(dist, 12 - dist)

    def key_compatibility_score(k1, m1, k2, m2):
        """Score key compatibility (0-10). Same key=10, relative major/minor=7, adjacent CoF=4-6."""
        if k1 is None or k2 is None:
            return 0  # No data, no points
        same_key = (k1 % 12) == (k2 % 12)
        same_mode = m1 == m2
        # Relative major/minor: same key class but different mode
        relative = same_key and not same_mode
        # Parallel: same root, different mode (e.g., C major vs C minor)
        if same_key and same_mode:
            return 10
        if relative:
            return 7
        dist = key_distance(k1, k2)
        if dist is None:
            return 0
        if dist <= 1:
            return 6
        if dist <= 2:
            return 4
        if dist <= 3:
            return 2
        return 0

    def genre_jaccard(set_a, set_b):
        """Jaccard similarity on genre words, not just exact genre strings."""
        words_a = set()
        for g in set_a:
            words_a.update(g.lower().split())
        words_b = set()
        for g in set_b:
            words_b.update(g.lower().split())
        # Remove noise words
        noise = {"music", "new", "contemporary", "modern"}
        words_a -= noise
        words_b -= noise
        if not words_a or not words_b:
            return 0.0
        intersection = words_a & words_b
        union = words_a | words_b
        return len(intersection) / len(union)

    # ── Step 5: Score candidates (new formula) ──
    seed_genre_set = set(style_queries)

    # Count how many style queries each artist matched
    artist_style_hits: dict[str, int] = {}
    for style in style_queries[:6]:
        resp2 = None  # We already searched above, track via found_artists
    # Re-derive from found_artists: each artist has matched_style
    for aid, ainfo in found_artists.items():
        artist_style_hits[aid] = artist_style_hits.get(aid, 0) + 1

    results = []
    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc)
    six_months_ago = now - timedelta(days=180)
    one_year_ago = now - timedelta(days=365)

    for cand in candidates:
        t = cand["track_data"]
        pop = t.get("popularity", 50)
        source_artist = cand["source_artist"]
        matched_style = cand["matched_style"]
        artist_genres = cand["artist_genres"]
        cand_feat = features_by_provider_id.get(t.get("id"), {})

        score = 0.0
        reasons = []

        # ── 1. Audio feature similarity (up to 30pts) ──
        audio_pts = 0.0
        cand_bpm = cand_feat.get("bpm") or cand_feat.get("tempo")
        cand_energy = cand_feat.get("energy")
        cand_valence = cand_feat.get("valence")
        cand_danceability = cand_feat.get("danceability")

        has_audio = False
        if seed_bpm and cand_bpm:
            has_audio = True
            # BPM similarity: within 10 BPM = full points, scales down to 40 BPM diff = 0
            bpm_diff = abs(seed_bpm - cand_bpm)
            # Handle double/half time (e.g., 75 BPM vs 150 BPM)
            half_diff = abs(seed_bpm - cand_bpm * 2)
            double_diff = abs(seed_bpm * 2 - cand_bpm)
            bpm_diff = min(bpm_diff, half_diff, double_diff)
            bpm_score = max(0, 12 - bpm_diff * 0.4)  # up to 12pts
            audio_pts += bpm_score
            if bpm_diff <= 5:
                reasons.append(f"BPM match ({int(cand_bpm)})")

        # Vibe vector: energy + valence + danceability (up to 18pts)
        vibe_components = 0
        vibe_distance = 0.0
        for seed_v, cand_v, weight in [
            (seed_energy, cand_energy, 1.0),
            (seed_valence, cand_valence, 0.8),
            (seed_danceability, cand_danceability, 0.7),
        ]:
            if seed_v is not None and cand_v is not None:
                has_audio = True
                vibe_components += 1
                vibe_distance += weight * ((seed_v - cand_v) ** 2)

        if vibe_components > 0:
            # Normalize: max possible distance ≈ 2.5 (all components at max diff)
            vibe_distance = (vibe_distance / vibe_components) ** 0.5
            vibe_pts = max(0, 18 * (1 - vibe_distance / 0.6))  # 0.6 diff = 0 pts
            audio_pts += vibe_pts
            if vibe_distance < 0.15:
                reasons.append("Vibe match")

        score += min(30, audio_pts)
        if has_audio and audio_pts >= 20:
            reasons.append("Audio similarity")

        # ── 2. Key compatibility (up to 10pts) ──
        cand_key = cand_feat.get("key")
        cand_mode = cand_feat.get("mode")
        key_pts = key_compatibility_score(seed_key, seed_mode, cand_key, cand_mode)
        score += key_pts
        if key_pts >= 7:
            reasons.append("Key compatible")

        # ── 3. Genre similarity — Jaccard (up to 25pts) ──
        jaccard = genre_jaccard(seed_genre_set, artist_genres)
        genre_pts = round(jaccard * 25, 1)
        score += genre_pts
        if jaccard > 0:
            # Find best matching genre for display
            best_genre = matched_style
            for g in artist_genres:
                if g.lower() in [s.lower() for s in seed_genre_set]:
                    best_genre = g
                    break
            reasons.append(f"Style: {best_genre}")

        # ── 4. Graduated style match (up to 15pts) ──
        # Based on how many style queries matched this artist
        hits = artist_style_hits.get(source_artist["id"], 1)
        total_styles = len(style_queries[:6])
        style_ratio = hits / max(1, total_styles)
        style_pts = round(style_ratio * 15, 1)
        score += style_pts

        # ── 5. Underground bonus (up to 10pts) ──
        if pop < 5:
            score += 10
            reasons.append("Deep underground")
        elif pop < 15:
            score += 7
            reasons.append("Hidden gem")
        elif pop < 25:
            score += 4

        # ── 6. Recency boost (up to 5pts) ──
        release_date_str = t.get("album", {}).get("release_date", "")
        try:
            if len(release_date_str) >= 10:
                rd = datetime.strptime(release_date_str[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
            elif len(release_date_str) == 4:
                rd = datetime(int(release_date_str), 1, 1, tzinfo=timezone.utc)
            else:
                rd = None
            if rd:
                if rd >= six_months_ago:
                    score += 5
                    reasons.append("New release")
                elif rd >= one_year_ago:
                    score += 3
        except Exception:
            pass

        # ── 7. Collaboration bonus (5pts, down from 15) ──
        track_artist_names = set(a.get("name", "").lower() for a in t.get("artists", []))
        if seed_artist_name.lower() in track_artist_names:
            score += 5
            reasons.append("Features seed artist")

        score = round(min(100, score), 1)

        artwork = None
        if t.get("album", {}).get("images"):
            artwork = t["album"]["images"][0]["url"]

        bpm_display = cand_bpm
        key_display = cand_key
        energy_display = cand_energy

        # Convert key number to note name for display
        KEY_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
        key_label = None
        if cand_key is not None and isinstance(cand_key, int) and 0 <= cand_key <= 11:
            mode_label = "maj" if cand_mode == 1 else "min"
            key_label = f"{KEY_NAMES[cand_key]} {mode_label}"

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
                "bpm": round(bpm_display) if bpm_display else None,
                "key": key_label or key_display,
                "energy": round(energy_display, 3) if energy_display is not None else None,
                "valence": round(cand_valence, 3) if cand_valence is not None else None,
                "danceability": round(cand_danceability, 3) if cand_danceability is not None else None,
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
