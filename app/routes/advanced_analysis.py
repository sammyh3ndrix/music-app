# -*- coding: utf-8 -*-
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

    # Visualization URLs - always available (Deezer fallback for tracks without preview)
    viz_base = f"/viz/track/{track.id}"
    viz_urls = {vtype: f"{viz_base}/{vtype}" for vtype in [
        "spectrogram", "chromagram", "waveform", "onset",
        "tempogram", "harmonic_percussive", "frequency_bands", "spectral_contrast"
    ]}

    audio_source = {"provider": "none", "confidence": 0.0, "reason": "unresolved"}
    try:
        from app.routes.visualizations import _resolve_track_audio
        src = _resolve_track_audio(track, track.id)
        audio_source = {
            "provider": src.get("provider"),
            "confidence": src.get("confidence"),
            "reason": src.get("reason"),
            "candidate": src.get("candidate"),
        }
    except Exception:
        pass

    # Try to get album_id from Spotify if we have the track's spotify ID
    _album_id = None
    try:
        if track.provider == "spotify" and track.provider_id:
            _album_id = track.provider_id  # Will be enriched below
    except Exception:
        pass

    result = {
        "track": {
            "id": track.id,
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "album_id": _album_id,
            "spotify_id": track.provider_id if track.provider == "spotify" else None,
            "duration_ms": track.duration_ms,
            "popularity": track.popularity,
            "artwork_url": track.artwork_url,
            "preview_url": track.preview_url,
        },
        "audio_source": audio_source,
        "sections": sections,
        "radar_overview": radar_data,
        "raw_features": features,
    }
    if viz_urls:
        result["visualizations"] = viz_urls
    return result


@router.get("/upload/{upload_id}/deep")
def deep_upload_analysis(
    upload_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Deep analysis for uploaded audio files — uses all 32 librosa features."""
    upload = db.query(Upload).filter(Upload.id == upload_id, Upload.user_id == user.id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    if not upload.features:
        raise HTTPException(status_code=400, detail="Upload not analyzed yet. Run POST /uploads/{id}/analyze first.")

    features = upload.features
    sections = {}

    # --- Rhythm & Tempo ---
    rhythm = {}
    if "bpm" in features:
        bpm = float(features["bpm"])
        rhythm["bpm"] = bpm
        rhythm["bpm_category"] = _categorize_bpm(bpm)
    if "onset_density" in features:
        rhythm["onset_density"] = float(features["onset_density"])
        rhythm["punchiness"] = "Very Punchy" if features["onset_density"] > 5 else ("Punchy" if features["onset_density"] > 3 else "Smooth")
    if "avg_onset_strength" in features:
        rhythm["avg_onset_strength"] = float(features["avg_onset_strength"])
    if "tempo_stability" in features:
        ts = float(features["tempo_stability"])
        rhythm["tempo_stability"] = ts
        rhythm["tempo_label"] = "Rock solid" if ts > 0.9 else ("Steady" if ts > 0.7 else ("Fluctuating" if ts > 0.4 else "Very loose"))
    if "beat_count" in features:
        rhythm["beat_count"] = int(features["beat_count"])
    sections["rhythm_and_tempo"] = {"label": "Rhythm & Tempo", "data": rhythm, "chart_type": "gauge"}

    # --- Energy & Dynamics ---
    energy = {}
    if "energy" in features:
        e = float(features["energy"])
        energy["rms_energy"] = e
        energy["energy_label"] = "Explosive" if e > 0.1 else ("Energetic" if e > 0.05 else ("Moderate" if e > 0.02 else "Chill"))
    if "energy_variability" in features:
        energy["energy_variability"] = float(features["energy_variability"])
    if "dynamic_range" in features:
        dr = float(features["dynamic_range"])
        energy["dynamic_range"] = dr
        energy["dynamics_label"] = "Highly dynamic" if dr > 0.15 else ("Dynamic" if dr > 0.08 else "Compressed")
    if "loudness_db" in features:
        energy["loudness_db"] = float(features["loudness_db"])
        energy["loudness_label"] = _categorize_loudness(float(features["loudness_db"]))
    if "zero_crossing_rate" in features:
        energy["zero_crossing_rate"] = float(features["zero_crossing_rate"])
        energy["percussive"] = float(features["zero_crossing_rate"]) > 0.08
    sections["energy_and_dynamics"] = {"label": "Energy & Dynamics", "data": energy, "chart_type": "bar"}

    # --- Mood & Emotion ---
    mood = {}
    if "valence" in features:
        mood["valence"] = float(features["valence"])
        mood["mood_label"] = _label_0_to_1(float(features["valence"]), "Dark / Sad", "Melancholic", "Neutral", "Happy / Euphoric")
    if "arousal" in features:
        mood["arousal"] = float(features["arousal"])
        mood["arousal_label"] = "High energy" if features["arousal"] > 0.6 else ("Moderate" if features["arousal"] > 0.4 else "Calm")
    if "valence" in features and "arousal" in features:
        mood["quadrant"] = _mood_quadrant(float(features["arousal"]), float(features["valence"]))
    sections["mood_and_emotion"] = {"label": "Mood & Emotion", "data": mood, "chart_type": "quadrant"}

    # --- Tonal Properties ---
    tonal = {}
    if "key" in features:
        tonal["key"] = features["key"]
        tonal["key_emotion"] = _key_emotion(features["key"])
    if "mode" in features:
        tonal["mode"] = features["mode"]
    if "key_confidence" in features:
        tonal["key_confidence"] = float(features["key_confidence"])
    if "harmonic_complexity" in features:
        hc = float(features["harmonic_complexity"])
        tonal["harmonic_complexity"] = hc
        tonal["harmony_label"] = "Very complex" if hc > 0.1 else ("Rich harmony" if hc > 0.05 else "Simple harmony")
    if "tonnetz" in features:
        tonal["tonnetz"] = features["tonnetz"]
    sections["tonal_properties"] = {"label": "Tonal Properties", "data": tonal, "chart_type": "info"}

    # --- Timbre & Texture ---
    texture = {}
    if "brightness" in features:
        b = float(features["brightness"])
        texture["spectral_centroid"] = b
        texture["brightness_label"] = "Bright / Crisp" if b > 3000 else ("Balanced" if b > 1500 else "Dark / Warm")
    if "spectral_width" in features:
        texture["spectral_width"] = float(features["spectral_width"])
    if "spectral_rolloff" in features:
        texture["spectral_rolloff"] = float(features["spectral_rolloff"])
    if "spectral_flatness" in features:
        sf = float(features["spectral_flatness"])
        texture["spectral_flatness"] = sf
        texture["tonality"] = "Noisy / Textural" if sf > 0.1 else ("Mixed" if sf > 0.01 else "Tonal / Melodic")
    if "spectral_contrast" in features:
        texture["spectral_contrast"] = features["spectral_contrast"]
    if "mfccs" in features:
        mfccs = features["mfccs"][:13]
        texture["mfcc_values"] = [round(float(m), 2) for m in mfccs]
        texture["mfcc_labels"] = [f"MFCC {i+1}" for i in range(len(mfccs))]
        texture["timbre_summary"] = _summarize_timbre(mfccs)
    sections["brightness_and_texture"] = {"label": "Brightness & Texture", "data": texture, "chart_type": "radar"}

    # --- Source Separation ---
    source = {}
    if "harmonic_percussive_ratio" in features:
        hp = float(features["harmonic_percussive_ratio"])
        source["harmonic_percussive_ratio"] = hp
        source["dominant"] = "Harmonic (melodic)" if hp > 1.5 else ("Balanced" if hp > 0.7 else "Percussive (beat-driven)")
    if "is_percussion_heavy" in features:
        source["is_percussion_heavy"] = features["is_percussion_heavy"]
    if "vocal_presence" in features:
        vp = float(features["vocal_presence"])
        source["vocal_presence"] = vp
        source["vocal_label"] = "Strong vocals" if vp > 0.5 else ("Some vocals" if vp > 0.25 else "Mostly instrumental")
    if "has_vocals_likely" in features:
        source["has_vocals_likely"] = features["has_vocals_likely"]
    sections["source_separation"] = {"label": "Source Separation", "data": source, "chart_type": "bar"}

    # --- Frequency Profile ---
    freq = {}
    if "freq_profile" in features:
        freq["profile"] = features["freq_profile"]
    if "sub_bass_energy" in features:
        freq["sub_bass_energy"] = float(features["sub_bass_energy"])
    bass_data = {}
    if "sub_bass_energy" in features:
        bass_data["sub_bass_energy"] = float(features["sub_bass_energy"])
        bass_data["has_808"] = features.get("has_808", False) if hasattr(features, "get") else False
        bass_data["bass_label"] = "Heavy 808s" if features.get("has_808") else "Standard bass"
    sections["frequency_profile"] = {"label": "Frequency Profile", "data": freq, "chart_type": "bar"}
    sections["bass_and_808"] = {"label": "808 / Bass Pattern", "data": bass_data, "chart_type": "bar"}

    # --- Structure ---
    structure = {}
    if "num_sections" in features:
        structure["num_sections"] = int(features["num_sections"])
    if "section_boundaries_sec" in features:
        structure["boundaries"] = features["section_boundaries_sec"]
    sections["structure"] = {"label": "Song Structure", "data": structure, "chart_type": "timeline"}

    # --- Radar Chart ---
    radar_data = _build_radar_upload(features)

    # --- Visualization URLs ---
    viz_base = f"/viz/upload/{upload_id}"
    viz_urls = {vtype: f"{viz_base}/{vtype}" for vtype in [
        "spectrogram", "chromagram", "waveform", "onset",
        "tempogram", "harmonic_percussive", "frequency_bands", "spectral_contrast"
    ]}

    return {
        "upload": {
            "id": upload.id,
            "title": upload.title or upload.original_name,
            "artist": upload.artist or "Unknown",
            "duration_sec": upload.duration_sec,
            "mood": upload.mood,
            "sentiment": upload.sentiment,
            "has_808": upload.has_808,
        },
        "sections": sections,
        "radar_overview": radar_data,
        "raw_features": features,
        "visualizations": viz_urls,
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


def _build_radar(features: dict) -> list:
    """Build radar chart data from available Spotify features."""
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


def _build_radar_upload(features: dict) -> list:
    """Build radar chart data from librosa analysis features (0-1 scale)."""
    radar = []

    if "energy" in features:
        # Normalize RMS energy to 0-1 (typical range 0-0.2)
        radar.append({"label": "Energy", "value": round(min(float(features["energy"]) / 0.15, 1.0), 3)})
    if "valence" in features:
        radar.append({"label": "Mood", "value": round(float(features["valence"]), 3)})
    if "arousal" in features:
        radar.append({"label": "Arousal", "value": round(float(features["arousal"]), 3)})
    if "tempo_stability" in features:
        radar.append({"label": "Tempo Stability", "value": round(float(features["tempo_stability"]), 3)})
    if "harmonic_percussive_ratio" in features:
        # Normalize: <0.5 = mostly percussive, >2 = mostly harmonic
        hp = float(features["harmonic_percussive_ratio"])
        radar.append({"label": "Melodic", "value": round(min(hp / 3.0, 1.0), 3)})
    if "vocal_presence" in features:
        radar.append({"label": "Vocals", "value": round(min(float(features["vocal_presence"]), 1.0), 3)})
    if "brightness" in features:
        # Normalize spectral centroid (typical 500-5000)
        radar.append({"label": "Brightness", "value": round(min(float(features["brightness"]) / 5000, 1.0), 3)})
    if "onset_density" in features:
        # Normalize onsets/sec (typical 0-10)
        radar.append({"label": "Rhythm Density", "value": round(min(float(features["onset_density"]) / 8.0, 1.0), 3)})

    return radar


def _comparison_verdict(overall: float) -> str:
    if overall >= 85: return "🔥 Nearly identical vibes!"
    if overall >= 70: return "✅ Very similar — great match"
    if overall >= 50: return "🤔 Some overlap, different feel"
    if overall >= 30: return "↔️ Quite different tracks"
    return "❌ Completely different vibes"
