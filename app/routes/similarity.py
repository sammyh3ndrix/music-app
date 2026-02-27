from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, Upload
from app.auth import get_current_user
from app.routes.recommendations import compute_similarity
import numpy as np

router = APIRouter(prefix="/similarity", tags=["similarity"])


@router.get("/details/{track_a_id}/{track_b_id}")
def similarity_details(
    track_a_id: int,
    track_b_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Deep similarity breakdown between two tracks.
    Returns individual scores for BPM, key, energy, mood, danceability,
    brightness, loudness, 808 pattern indicators, and overall score.
    Click-into detail view for the frontend.
    """
    track_a = db.query(Track).filter(Track.id == track_a_id).first()
    track_b = db.query(Track).filter(Track.id == track_b_id).first()

    if not track_a or not track_b:
        raise HTTPException(status_code=404, detail="One or both tracks not found")
    if not track_a.features or not track_b.features:
        raise HTTPException(status_code=400, detail="Both tracks need audio features")

    fa, fb = track_a.features, track_b.features

    def safe_diff(key, scale=1.0):
        if key in fa and key in fb:
            a, b = float(fa[key]), float(fb[key])
            diff = abs(a - b)
            match_pct = max(0, round(100 - (diff * scale), 1))
            return {"a": round(a, 3), "b": round(b, 3), "diff": round(diff, 3), "match_pct": match_pct}
        return None

    breakdown = {}

    # BPM
    bpm = safe_diff("bpm", scale=2)
    if bpm:
        breakdown["bpm"] = {**bpm, "label": "Tempo (BPM)", "chart_type": "gauge"}

    # Key
    if "key" in fa and "key" in fb:
        match = fa["key"] == fb["key"]
        breakdown["key"] = {
            "a": fa["key"], "b": fb["key"],
            "match": match,
            "match_pct": 100 if match else 30,
            "label": "Musical Key",
            "chart_type": "comparison",
        }

    # Energy
    energy = safe_diff("energy", scale=200)
    if energy:
        breakdown["energy"] = {**energy, "label": "Energy", "chart_type": "bar"}

    # Danceability
    dance = safe_diff("danceability", scale=200)
    if dance:
        breakdown["danceability"] = {**dance, "label": "Danceability", "chart_type": "bar"}

    # Valence (mood)
    valence = safe_diff("valence", scale=200)
    if valence:
        breakdown["mood"] = {**valence, "label": "Mood / Vibe", "chart_type": "bar"}

    # Acousticness
    acoustic = safe_diff("acousticness", scale=200)
    if acoustic:
        breakdown["acousticness"] = {**acoustic, "label": "Acousticness", "chart_type": "bar"}

    # Speechiness
    speech = safe_diff("speechiness", scale=200)
    if speech:
        breakdown["speechiness"] = {**speech, "label": "Speechiness", "chart_type": "bar"}

    # Loudness
    loudness = safe_diff("loudness", scale=5)
    if loudness:
        breakdown["loudness"] = {**loudness, "label": "Loudness (dB)", "chart_type": "bar"}

    # Brightness (spectral centroid)
    brightness = safe_diff("brightness", scale=0.02)
    if brightness:
        breakdown["brightness"] = {**brightness, "label": "Brightness", "chart_type": "bar"}

    # Zero crossing rate (indicator of percussive/808 content)
    zcr = safe_diff("zero_crossing_rate", scale=2000)
    if zcr:
        breakdown["percussion_indicator"] = {**zcr, "label": "Percussion / 808 Pattern Indicator", "chart_type": "bar"}

    # MFCC (timbral similarity)
    if "mfccs" in fa and "mfccs" in fb:
        mfcc_a = np.array(fa["mfccs"][:13])
        mfcc_b = np.array(fb["mfccs"][:13])
        cos_sim = float(np.dot(mfcc_a, mfcc_b) / (np.linalg.norm(mfcc_a) * np.linalg.norm(mfcc_b) + 1e-8))
        breakdown["timbre"] = {
            "cosine_similarity": round(cos_sim, 4),
            "match_pct": round(max(0, cos_sim * 100), 1),
            "label": "Timbral Similarity (MFCCs)",
            "chart_type": "radar",
            "mfccs_a": [round(x, 2) for x in fa["mfccs"][:13]],
            "mfccs_b": [round(x, 2) for x in fb["mfccs"][:13]],
        }

    # Overall
    overall = compute_similarity(fa, fb)

    # Radar chart data
    radar_keys = ["energy", "danceability", "mood", "acousticness", "speechiness", "brightness"]
    radar_a = []
    radar_b = []
    radar_labels = []
    for key in radar_keys:
        if key in breakdown and "a" in breakdown[key]:
            radar_labels.append(breakdown[key]["label"])
            radar_a.append(breakdown[key]["a"])
            radar_b.append(breakdown[key]["b"])

    return {
        "track_a": {"id": track_a.id, "title": track_a.title, "artist": track_a.artist},
        "track_b": {"id": track_b.id, "title": track_b.title, "artist": track_b.artist},
        "overall_similarity": overall,
        "breakdown": breakdown,
        "radar_chart": {
            "labels": radar_labels,
            "track_a_values": radar_a,
            "track_b_values": radar_b,
        },
    }
