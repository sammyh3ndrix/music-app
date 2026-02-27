from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, Upload
from app.auth import get_current_user
import numpy as np

router = APIRouter(prefix="/analysis", tags=["advanced analysis"])


@router.get("/track/{track_id}/deep")
def deep_track_analysis(
    track_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Super in-depth stats for a single track.
    Shows all available audio features with chart-ready data.
    Like Shazam's detail page but way more detailed.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail="Track not found")

    features = track.features or {}

    # Build detailed analysis sections
    sections = {}

    # --- Rhythm & Tempo ---
    rhythm = {}
    if "bpm" in features:
        bpm = float(features["bpm"])
        rhythm["bpm"] = bpm
        rhythm["bpm_category"] = _categorize_bpm(bpm)
        rhythm["beats_per_bar"] = 4  # assumed 4/4
        rhythm["estimated_bars"] = round((track.duration_ms / 1000 / 60) * bpm / 4, 0) if track.duration_ms else None
    if "danceability" in features:
        rhythm["danceability"] = float(features["danceability"])
        rhythm["danceability_label"] = _label_0_to_1(float(features["danceability"]), "Low groove", "Moderate groove", "High groove", "Club banger")
    sections["rhythm_and_tempo"] = {"label": "Rhythm & Tempo", "data": rhythm, "chart_type": "gauge"}

    # --- Energy & Dynamics ---
    energy = {}
    if "energy" in features:
        energy["energy"] = float(features["energy"])
        energy["energy_label"] = _label_0_to_1(float(features["energy"]), "Chill", "Moderate", "Energetic", "Explosive")
    if "loudness" in features:
        energy["loudness_db"] = float(features["loudness"])
        energy["loudness_label"] = _categorize_loudness(float(features["loudness"]))
    if "zero_crossing_rate" in features:
        zcr = float(features["zero_crossing_rate"])
        energy["zero_crossing_rate"] = zcr
        energy["percussive"] = zcr > 0.08
    sections["energy_and_dynamics"] = {"label": "Energy & Dynamics", "data": energy, "chart_type": "bar"}

    # --- Mood & Emotion ---
    mood = {}
    if "valence" in features:
        val = float(features["valence"])
        mood["valence"] = val
        mood["mood_label"] = _label_0_to_1(val, "Dark / Sad", "Melancholic", "Neutral", "Happy / Euphoric")
    if "energy" in features and "valence" in features:
        mood["quadrant"] = _mood_quadrant(float(features["energy"]), float(features["valence"]))
    sections["mood_and_emotion"] = {"label": "Mood & Emotion", "data": mood, "chart_type": "quadrant"}

    # --- Tonal Properties ---
    tonal = {}
    if "key" in features:
        tonal["key"] = features["key"]
        tonal["key_emotion"] = _key_emotion(features["key"])
    if "acousticness" in features:
        tonal["acousticness"] = float(features["acousticness"])
        tonal["acoustic_label"] = "Acoustic" if float(features["acousticness"]) > 0.5 else "Electronic/Produced"
    if "instrumentalness" in features:
        tonal["instrumentalness"] = float(features["instrumentalness"])
        tonal["has_vocals"] = float(features["instrumentalness"]) < 0.5
    sections["tonal_properties"] = {"label": "Tonal Properties", "data": tonal, "chart_type": "info"}

    # --- Vocal & Speech ---
    vocal = {}
    if "speechiness" in features:
        sp = float(features["speechiness"])
        vocal["speechiness"] = sp
        if sp > 0.66:
            vocal["type"] = "Spoken word / Podcast"
        elif sp > 0.33:
            vocal["type"] = "Rap / Spoken sections"
        else:
            vocal["type"] = "Singing / Melodic"
    sections["vocal_and_speech"] = {"label": "Vocal & Speech", "data": vocal, "chart_type": "bar"}

    # --- Brightness & Texture ---
    texture = {}
    if "brightness" in features:
        b = float(features["brightness"])
        texture["spectral_centroid"] = b
        texture["brightness_label"] = "Bright / Crisp" if b > 3000 else ("Balanced" if b > 1500 else "Dark / Warm")
    if "mfccs" in features:
        mfccs = features["mfccs"][:13]
        texture["mfcc_values"] = [round(float(m), 2) for m in mfccs]
        texture["mfcc_labels"] = [f"MFCC {i+1}" for i in range(len(mfccs))]
        texture["timbre_summary"] = _summarize_timbre(mfccs)
    sections["brightness_and_texture"] = {"label": "Brightness & Texture", "data": texture, "chart_type": "radar"}

    # --- 808 / Bass Pattern Indicators ---
    bass = {}
    if "mfccs" in features and len(features["mfccs"]) >= 2:
        low_energy = float(features["mfccs"][0])  # First MFCC correlates with overall energy/bass
        bass["low_frequency_energy"] = round(low_energy, 2)
        bass["bass_heavy"] = low_energy > 0
        bass["bass_label"] = "Heavy 808s likely" if low_energy > 50 else ("Moderate bass" if low_energy > 0 else "Light bass")
    if "zero_crossing_rate" in features:
        bass["percussion_density"] = round(float(features["zero_crossing_rate"]) * 1000, 2)
    sections["bass_and_808"] = {"label": "808 / Bass Pattern", "data": bass, "chart_type": "bar"}

    # --- Radar Chart (overview) ---
    radar_data = _build_radar(features)

    return {
        "track": {
            "id": track.id,
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "duration_ms": track.duration_ms,
            "popularity": track.popularity,
            "artwork_url": track.artwork_url,
            "preview_url": track.preview_url,
        },
        "sections": sections,
        "radar_overview": radar_data,
        "raw_features": features,
    }


@router.get("/upload/{upload_id}/deep")
def deep_upload_analysis(
    upload_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Deep analysis for uploaded audio files."""
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    if not upload.features:
        raise HTTPException(status_code=400, detail="Upload not analyzed yet. Run POST /uploads/{id}/analyze first.")

    features = upload.features
    sections = {}

    # Same analysis as tracks but using librosa features
    rhythm = {}
    if "bpm" in features:
        bpm = float(features["bpm"])
        rhythm["bpm"] = bpm
        rhythm["bpm_category"] = _categorize_bpm(bpm)
    sections["rhythm_and_tempo"] = {"label": "Rhythm & Tempo", "data": rhythm, "chart_type": "gauge"}

    energy = {}
    if "energy" in features:
        energy["rms_energy"] = float(features["energy"])
    if "zero_crossing_rate" in features:
        energy["zero_crossing_rate"] = float(features["zero_crossing_rate"])
        energy["percussive"] = float(features["zero_crossing_rate"]) > 0.08
    sections["energy_and_dynamics"] = {"label": "Energy & Dynamics", "data": energy, "chart_type": "bar"}

    tonal = {}
    if "key" in features:
        tonal["key"] = features["key"]
        tonal["key_emotion"] = _key_emotion(features["key"])
    sections["tonal_properties"] = {"label": "Tonal Properties", "data": tonal, "chart_type": "info"}

    texture = {}
    if "brightness" in features:
        b = float(features["brightness"])
        texture["spectral_centroid"] = b
        texture["brightness_label"] = "Bright / Crisp" if b > 3000 else ("Balanced" if b > 1500 else "Dark / Warm")
    if "mfccs" in features:
        mfccs = features["mfccs"][:13]
        texture["mfcc_values"] = [round(float(m), 2) for m in mfccs]
        texture["mfcc_labels"] = [f"MFCC {i+1}" for i in range(len(mfccs))]
        texture["timbre_summary"] = _summarize_timbre(mfccs)
    sections["brightness_and_texture"] = {"label": "Brightness & Texture", "data": texture, "chart_type": "radar"}

    bass = {}
    if "mfccs" in features and len(features["mfccs"]) >= 2:
        low_energy = float(features["mfccs"][0])
        bass["low_frequency_energy"] = round(low_energy, 2)
        bass["bass_heavy"] = low_energy > 0
        bass["bass_label"] = "Heavy 808s likely" if low_energy > 50 else ("Moderate bass" if low_energy > 0 else "Light bass")
    sections["bass_and_808"] = {"label": "808 / Bass Pattern", "data": bass, "chart_type": "bar"}

    radar_data = _build_radar(features)

    return {
        "upload": {
            "id": upload.id,
            "title": upload.title or upload.original_name,
            "artist": upload.artist or "Unknown",
            "duration_sec": upload.duration_sec,
        },
        "sections": sections,
        "radar_overview": radar_data,
        "raw_features": features,
    }


@router.get("/compare/{id_a}/{id_b}")
def compare_tracks_advanced(
    id_a: int,
    id_b: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Side-by-side advanced comparison of two tracks.
    Returns chart-ready data for every dimension.
    """
    track_a = db.query(Track).filter(Track.id == id_a).first()
    track_b = db.query(Track).filter(Track.id == id_b).first()

    if not track_a or not track_b:
        raise HTTPException(status_code=404, detail="One or both tracks not found")

    fa = track_a.features or {}
    fb = track_b.features or {}

    comparisons = []

    # Define all comparison dimensions
    dimensions = [
        ("bpm", "BPM / Tempo", "gauge", 0, 200),
        ("energy", "Energy", "bar", 0, 1),
        ("danceability", "Danceability", "bar", 0, 1),
        ("valence", "Mood / Vibe", "bar", 0, 1),
        ("acousticness", "Acousticness", "bar", 0, 1),
        ("speechiness", "Speechiness", "bar", 0, 1),
        ("instrumentalness", "Instrumentalness", "bar", 0, 1),
        ("loudness", "Loudness (dB)", "bar", -60, 0),
        ("brightness", "Brightness", "bar", 0, 8000),
        ("zero_crossing_rate", "Percussion Density", "bar", 0, 0.2),
    ]

    for key, label, chart, min_val, max_val in dimensions:
        if key in fa or key in fb:
            val_a = float(fa.get(key, 0))
            val_b = float(fb.get(key, 0))
            diff = abs(val_a - val_b)
            range_size = max_val - min_val if max_val != min_val else 1
            match_pct = max(0, round(100 - (diff / range_size * 100), 1))

            comparisons.append({
                "dimension": key,
                "label": label,
                "track_a": round(val_a, 4),
                "track_b": round(val_b, 4),
                "diff": round(diff, 4),
                "match_pct": match_pct,
                "chart_type": chart,
                "winner": "A" if val_a > val_b else ("B" if val_b > val_a else "tie"),
            })

    # MFCC comparison (timbre)
    if "mfccs" in fa and "mfccs" in fb:
        mfcc_a = np.array(fa["mfccs"][:13])
        mfcc_b = np.array(fb["mfccs"][:13])
        cos_sim = float(np.dot(mfcc_a, mfcc_b) / (np.linalg.norm(mfcc_a) * np.linalg.norm(mfcc_b) + 1e-8))
        comparisons.append({
            "dimension": "timbre",
            "label": "Timbral Similarity",
            "track_a": [round(x, 2) for x in fa["mfccs"][:13]],
            "track_b": [round(x, 2) for x in fb["mfccs"][:13]],
            "cosine_similarity": round(cos_sim, 4),
            "match_pct": round(max(0, cos_sim * 100), 1),
            "chart_type": "radar",
        })

    # Overall
    match_scores = [c["match_pct"] for c in comparisons if "match_pct" in c]
    overall = round(sum(match_scores) / len(match_scores), 1) if match_scores else 0

    return {
        "track_a": {"id": track_a.id, "title": track_a.title, "artist": track_a.artist, "artwork": track_a.artwork_url},
        "track_b": {"id": track_b.id, "title": track_b.title, "artist": track_b.artist, "artwork": track_b.artwork_url},
        "overall_match": overall,
        "comparisons": comparisons,
        "verdict": _comparison_verdict(overall),
    }


# ─── Helper functions ───

def _categorize_bpm(bpm: float) -> str:
    if bpm < 70: return "Very Slow (Ballad)"
    if bpm < 100: return "Slow (R&B / Lo-Fi)"
    if bpm < 120: return "Moderate (Pop / Hip-Hop)"
    if bpm < 140: return "Upbeat (Dance / EDM)"
    if bpm < 170: return "Fast (Drum & Bass / Punk)"
    return "Very Fast (Speedcore)"


def _categorize_loudness(db: float) -> str:
    if db > -5: return "Very Loud (Compressed)"
    if db > -10: return "Loud (Radio-ready)"
    if db > -20: return "Moderate"
    return "Quiet / Dynamic"


def _label_0_to_1(val: float, low: str, mid_low: str, mid_high: str, high: str) -> str:
    if val < 0.25: return low
    if val < 0.5: return mid_low
    if val < 0.75: return mid_high
    return high


def _mood_quadrant(energy: float, valence: float) -> str:
    if energy >= 0.5 and valence >= 0.5: return "Happy & Energetic 🎉"
    if energy >= 0.5 and valence < 0.5: return "Angry & Intense 😤"
    if energy < 0.5 and valence >= 0.5: return "Chill & Peaceful 😌"
    return "Sad & Dark 🌧️"


def _key_emotion(key: str) -> str:
    key_emotions = {
        "C": "Pure, simple, innocent",
        "C#": "Despair, grief, dark",
        "D": "Triumphant, victorious",
        "D#": "Anxiety, brooding",
        "E": "Joyful, bright, warm",
        "F": "Furious, passionate",
        "F#": "Mysterious, ethereal",
        "G": "Calm, pastoral, romantic",
        "G#": "Death, judgment, dark",
        "A": "Cheerful, optimistic",
        "A#": "Dark, ominous, powerful",
        "B": "Wild, passionate, harsh",
    }
    return key_emotions.get(key, "Unknown")


def _summarize_timbre(mfccs: list) -> str:
    if len(mfccs) < 2:
        return "Insufficient data"
    first = float(mfccs[0])
    second = float(mfccs[1])
    if first > 100 and second < 0:
        return "Warm, bass-heavy with smooth highs"
    if first > 50:
        return "Rich, full-bodied sound"
    if first < -50:
        return "Thin, airy texture"
    return "Balanced tonal quality"


def _build_radar(features: dict) -> dict:
    """Build radar chart data from available features."""
    radar_keys = {
        "energy": "Energy",
        "danceability": "Danceability",
        "valence": "Mood",
        "acousticness": "Acousticness",
        "speechiness": "Speechiness",
        "instrumentalness": "Instrumentalness",
    }
    labels = []
    values = []
    for key, label in radar_keys.items():
        if key in features:
            labels.append(label)
            values.append(round(float(features[key]), 3))

    return [{"label": l, "value": v} for l, v in zip(labels, values)] if labels else []


def _comparison_verdict(overall: float) -> str:
    if overall >= 85: return "🔥 Nearly identical vibes!"
    if overall >= 70: return "✅ Very similar — great match"
    if overall >= 50: return "🤔 Some overlap, different feel"
    if overall >= 30: return "↔️ Quite different tracks"
    return "❌ Completely different vibes"
