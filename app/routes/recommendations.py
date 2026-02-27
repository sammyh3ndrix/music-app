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
    return {"based_on": f"{len(liked_tracks)} liked tracks", "results": results[:limit]}


@router.get("/underground")
def discover_underground(
    seed_track_id: int = Query(None, description="Optional seed track to find similar underground artists"),
    max_popularity: int = Query(30, ge=0, le=100, description="Max popularity score (lower = more underground)"),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Discover underground artists with similar sound.
    Finds tracks with low popularity that sound like your seed track or liked tracks.
    """
    if seed_track_id:
        seed = db.query(Track).filter(Track.id == seed_track_id).first()
        if not seed or not seed.features:
            raise HTTPException(status_code=400, detail="Seed track not found or has no features")
        seed_features = seed.features
        seed_label = f"{seed.title} by {seed.artist}"
    else:
        # Use taste profile from likes
        likes = db.query(Like).filter(Like.user_id == user.id, Like.track_id.isnot(None)).all()
        if not likes:
            raise HTTPException(status_code=400, detail="Provide a seed track or like some tracks first")

        liked_tracks = db.query(Track).filter(
            Track.id.in_([l.track_id for l in likes]),
            Track.features.isnot(None)
        ).all()

        if not liked_tracks:
            raise HTTPException(status_code=400, detail="No liked tracks with features")

        # Build taste profile
        seed_features = {}
        for key in ["bpm", "energy", "danceability", "valence", "brightness"]:
            vals = [float(t.features.get(key, 0)) for t in liked_tracks if t.features and key in t.features]
            if vals:
                seed_features[key] = sum(vals) / len(vals)
        seed_label = f"your taste ({len(liked_tracks)} liked tracks)"

    # Find underground tracks
    underground = db.query(Track).filter(
        Track.features.isnot(None),
        (Track.popularity <= max_popularity) | (Track.popularity.is_(None))
    ).all()

    results = []
    for track in underground:
        sim_score = compute_similarity(seed_features, track.features)
        reasons = explain_similarity(seed_features, track.features)
        results.append({
            "track": {
                "id": track.id,
                "title": track.title,
                "artist": track.artist,
                "popularity": track.popularity,
                "provider": track.provider,
                "preview_url": track.preview_url,
            },
            "similarity_score": sim_score,
            "reasons": reasons,
            "underground_tag": "💎 Hidden Gem" if (track.popularity or 0) < 15 else "🔥 Rising",
        })

    results.sort(key=lambda x: x["similarity_score"], reverse=True)
    return {
        "based_on": seed_label,
        "max_popularity": max_popularity,
        "found": len(results),
        "results": results[:limit],
    }
