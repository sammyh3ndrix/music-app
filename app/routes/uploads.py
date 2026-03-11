from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Body
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Upload, User
from app.schemas import UploadResponse, AnalysisResponse
from app.auth import get_current_user
from dotenv import load_dotenv
import os
import uuid
import aiofiles

load_dotenv()
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

router = APIRouter(prefix="/uploads", tags=["uploads"])

ALLOWED_TYPES = {"audio/mpeg", "audio/wav", "audio/x-wav", "audio/flac", "audio/ogg", "audio/mp4", "audio/aac"}


def _ensure_ffmpeg():
    """Make sure ffmpeg is discoverable by librosa/soundfile."""
    try:
        import imageio_ffmpeg
        ffmpeg_path = imageio_ffmpeg.get_ffmpeg_exe()
        ffmpeg_dir = os.path.dirname(ffmpeg_path)
        if ffmpeg_dir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")
    except ImportError:
        pass  # Hope system ffmpeg is in PATH


def _run_analysis(upload: Upload, db: Session):
    """Run audio analysis on an upload in-place. Returns features dict."""
    upload.status = "analyzing"
    db.commit()

    # Pre-flight checks
    if not os.path.exists(upload.file_path):
        upload.status = "error"
        upload.error_message = "File not found on disk"
        db.commit()
        raise FileNotFoundError(f"Upload file missing: {upload.file_path}")

    try:
        import librosa
    except ImportError:
        upload.status = "error"
        upload.error_message = "librosa not installed — run: pip install librosa"
        db.commit()
        raise ImportError("librosa is required for audio analysis. Install with: pip install librosa")

    _ensure_ffmpeg()

    try:
        import numpy as np

        y, sr = librosa.load(upload.file_path, sr=22050, mono=True)
        duration = float(librosa.get_duration(y=y, sr=sr))

        # ==================== RHYTHM & TEMPO ====================
        # BPM + beat positions
        tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
        bpm = float(tempo) if not hasattr(tempo, '__len__') else float(tempo[0])
        beat_times = librosa.frames_to_time(beat_frames, sr=sr).tolist()

        # Onset detection (attack transients — how "punchy" the track is)
        onset_env = librosa.onset.onset_strength(y=y, sr=sr)
        onset_frames = librosa.onset.onset_detect(y=y, sr=sr)
        onset_density = len(onset_frames) / max(duration, 1)  # onsets per second
        avg_onset_strength = float(np.mean(onset_env))

        # Tempogram — tempo stability over time
        tempogram = librosa.feature.tempogram(onset_envelope=onset_env, sr=sr)
        tempo_stability = float(1.0 - np.std(np.argmax(tempogram, axis=0)) / max(np.mean(np.argmax(tempogram, axis=0)), 1))
        tempo_stability = max(0, min(1, tempo_stability))

        # ==================== PITCH & HARMONY ====================
        # Key + major/minor detection via chroma
        chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
        key_names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
        chroma_mean = np.mean(chroma, axis=1)
        key_idx = int(np.argmax(chroma_mean))
        key = key_names[key_idx]

        # Major vs minor: compare major and minor profiles (Krumhansl-Kessler)
        major_profile = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
        minor_profile = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
        major_corr = float(np.corrcoef(np.roll(chroma_mean, -key_idx), major_profile)[0, 1])
        minor_corr = float(np.corrcoef(np.roll(chroma_mean, -key_idx), minor_profile)[0, 1])
        mode = "major" if major_corr > minor_corr else "minor"
        key_confidence = float(max(major_corr, minor_corr))

        # Tonnetz (tonal centroid — harmonic relationships)
        tonnetz = librosa.feature.tonnetz(y=y, sr=sr)
        tonnetz_means = [float(x) for x in np.mean(tonnetz, axis=1)]
        harmonic_complexity = float(np.std(tonnetz))

        # ==================== TIMBRE & TEXTURE ====================
        # Energy (RMS) + dynamics
        rms = librosa.feature.rms(y=y)
        energy = float(np.mean(rms))
        energy_std = float(np.std(rms))
        dynamic_range = float(np.max(rms) - np.min(rms))
        loudness_db = float(20 * np.log10(energy + 1e-10))

        # Spectral features
        centroid = librosa.feature.spectral_centroid(y=y, sr=sr)
        brightness = float(np.mean(centroid))

        bandwidth = librosa.feature.spectral_bandwidth(y=y, sr=sr)
        spectral_width = float(np.mean(bandwidth))

        rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr)
        spectral_rolloff = float(np.mean(rolloff))

        flatness = librosa.feature.spectral_flatness(y=y)
        spectral_flatness = float(np.mean(flatness))  # 0=tonal, 1=noisy

        contrast = librosa.feature.spectral_contrast(y=y, sr=sr)
        spectral_contrast = [float(x) for x in np.mean(contrast, axis=1)]

        # Zero crossing rate
        zcr = librosa.feature.zero_crossing_rate(y)
        zero_crossing = float(np.mean(zcr))

        # MFCCs (first 13)
        mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
        mfcc_means = [float(x) for x in np.mean(mfccs, axis=1)]

        # ==================== FREQUENCY ANALYSIS ====================
        S = np.abs(librosa.stft(y))
        freqs = librosa.fft_frequencies(sr=sr)
        total_spec_energy = float(np.mean(S)) + 1e-10

        # Sub-bass (20-80 Hz) — 808 detection
        sub_bass_mask = (freqs >= 20) & (freqs <= 80)
        sub_bass_energy = float(np.mean(S[sub_bass_mask])) if sub_bass_mask.any() else 0.0
        has_808 = (sub_bass_energy / total_spec_energy) > 0.15

        # Bass (80-250 Hz)
        bass_mask = (freqs >= 80) & (freqs <= 250)
        bass_energy = float(np.mean(S[bass_mask])) if bass_mask.any() else 0.0

        # Mids (250-4000 Hz) — vocal range
        mids_mask = (freqs >= 250) & (freqs <= 4000)
        mids_energy = float(np.mean(S[mids_mask])) if mids_mask.any() else 0.0

        # Highs (4000-16000 Hz) — air/sparkle
        highs_mask = (freqs >= 4000) & (freqs <= 16000)
        highs_energy = float(np.mean(S[highs_mask])) if highs_mask.any() else 0.0

        # Frequency band ratios (normalized)
        band_total = sub_bass_energy + bass_energy + mids_energy + highs_energy + 1e-10
        freq_profile = {
            "sub_bass": round(sub_bass_energy / band_total, 3),
            "bass": round(bass_energy / band_total, 3),
            "mids": round(mids_energy / band_total, 3),
            "highs": round(highs_energy / band_total, 3),
        }

        # ==================== HARMONIC/PERCUSSIVE SEPARATION ====================
        y_harmonic, y_percussive = librosa.effects.hpss(y)
        harmonic_energy = float(np.mean(np.abs(y_harmonic)))
        percussive_energy = float(np.mean(np.abs(y_percussive)))
        hp_ratio = harmonic_energy / (percussive_energy + 1e-10)
        is_percussion_heavy = hp_ratio < 1.0

        # ==================== VOCAL PRESENCE ESTIMATION ====================
        # Vocal range (roughly 85-1100 Hz fundamental, 1000-4000 Hz harmonics)
        vocal_mask = (freqs >= 85) & (freqs <= 4000)
        vocal_energy = float(np.mean(S[vocal_mask])) if vocal_mask.any() else 0.0
        vocal_presence = vocal_energy / total_spec_energy
        has_vocals_likely = vocal_presence > 0.3 and hp_ratio > 0.8

        # ==================== STRUCTURE ESTIMATION ====================
        # Segment boundaries (verse/chorus/bridge detection)
        try:
            bound_frames = librosa.segment.agglomerative(chroma, k=None)
            segment_times = librosa.frames_to_time(bound_frames, sr=sr).tolist()
            num_sections = len(segment_times)
        except Exception:
            segment_times = []
            num_sections = 0

        # ==================== MOOD CLASSIFICATION (enhanced) ====================
        # Use multiple features for better mood estimation
        valence = 0.5  # baseline
        arousal = 0.5

        # BPM affects arousal
        if bpm > 130: arousal += 0.2
        elif bpm > 110: arousal += 0.1
        elif bpm < 80: arousal -= 0.2
        elif bpm < 100: arousal -= 0.1

        # Energy affects arousal
        if energy > 0.05: arousal += 0.15
        elif energy < 0.02: arousal -= 0.15

        # Major/minor affects valence
        if mode == "major": valence += 0.15
        else: valence -= 0.15

        # Brightness affects valence
        if brightness > 2500: valence += 0.1
        elif brightness < 1200: valence -= 0.1

        # Spectral flatness (noise vs tonal)
        if spectral_flatness > 0.1: arousal += 0.05  # noisier = more energetic

        arousal = max(0, min(1, arousal))
        valence = max(0, min(1, valence))

        # Map valence/arousal to mood
        if arousal > 0.6 and valence > 0.55:
            mood = "Energetic"
        elif arousal > 0.6 and valence <= 0.55:
            mood = "Aggressive"
        elif arousal <= 0.4 and valence > 0.55:
            mood = "Peaceful"
        elif arousal <= 0.4 and valence <= 0.45:
            mood = "Melancholic"
        elif valence > 0.55:
            mood = "Upbeat"
        elif valence <= 0.45:
            mood = "Dark"
        else:
            mood = "Neutral"

        # Sentiment from valence
        if valence > 0.6:
            sentiment = "Positive"
        elif valence < 0.4:
            sentiment = "Dark"
        elif valence < 0.45:
            sentiment = "Introspective"
        else:
            sentiment = "Balanced"

        # ==================== COMPILE FEATURES ====================
        features = {
            # Core
            "bpm": round(bpm, 1),
            "key": key,
            "mode": mode,
            "key_confidence": round(key_confidence, 3),
            "duration_sec": round(duration, 2),

            # Rhythm
            "onset_density": round(onset_density, 2),
            "avg_onset_strength": round(avg_onset_strength, 4),
            "tempo_stability": round(tempo_stability, 3),
            "beat_count": len(beat_times),

            # Energy & Dynamics
            "energy": round(energy, 6),
            "energy_variability": round(energy_std, 6),
            "dynamic_range": round(dynamic_range, 6),
            "loudness_db": round(loudness_db, 2),

            # Timbre
            "brightness": round(brightness, 2),
            "spectral_width": round(spectral_width, 2),
            "spectral_rolloff": round(spectral_rolloff, 2),
            "spectral_flatness": round(spectral_flatness, 6),
            "spectral_contrast": [round(x, 4) for x in spectral_contrast],
            "zero_crossing_rate": round(zero_crossing, 6),
            "mfccs": [round(x, 4) for x in mfcc_means],

            # Harmony
            "tonnetz": [round(x, 4) for x in tonnetz_means],
            "harmonic_complexity": round(harmonic_complexity, 4),

            # Frequency Profile
            "freq_profile": freq_profile,
            "sub_bass_energy": round(sub_bass_energy, 6),

            # Source Separation
            "harmonic_percussive_ratio": round(hp_ratio, 3),
            "is_percussion_heavy": is_percussion_heavy,

            # Vocal
            "vocal_presence": round(vocal_presence, 3),
            "has_vocals_likely": has_vocals_likely,

            # Structure
            "num_sections": num_sections,
            "section_boundaries_sec": [round(t, 2) for t in segment_times[:20]],

            # Mood (valence/arousal model)
            "valence": round(valence, 3),
            "arousal": round(arousal, 3),
        }

        upload.features = features
        upload.duration_sec = duration
        upload.mood = mood
        upload.has_808 = has_808
        upload.sentiment = sentiment
        upload.status = "published"
        db.commit()

        return features

    except ImportError:
        raise  # Already handled above
    except Exception as e:
        upload.status = "error"
        error_msg = str(e)[:500]
        # Common issues
        if "NoBackendError" in error_msg or "audioread" in error_msg:
            error_msg = f"Cannot decode audio format. Install ffmpeg: pip install imageio-ffmpeg. Original: {error_msg}"
        upload.error_message = error_msg
        db.commit()
        print(f"[UPLOAD] Analysis failed for {upload.id}: {error_msg}")
        raise e


@router.post("", response_model=UploadResponse)
@router.post("/", response_model=UploadResponse, include_in_schema=False)
async def upload_file(
    file: UploadFile = File(...),
    user_id: int = Form(...),
    title: str = Form(None),
    artist: str = Form(None),
    genre: str = Form(None),
    release_date: str = Form(None),
    artwork_url: str = Form(None),
    db: Session = Depends(get_db),
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file.content_type}")

    ext = os.path.splitext(file.filename)[1]
    unique_name = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_name)

    async with aiofiles.open(file_path, "wb") as f:
        content = await file.read()
        await f.write(content)

    upload = Upload(
        user_id=user_id,
        filename=unique_name,
        original_name=file.filename,
        file_path=file_path,
        file_size=len(content),
        mime_type=file.content_type,
        title=title,
        artist=artist,
        genre=genre,
        release_date=release_date,
        artwork_url=artwork_url,
        status="pending",
    )
    db.add(upload)
    db.commit()
    db.refresh(upload)

    # Auto-analyze in background thread (don't block the response)
    import threading
    from app.database import SessionLocal

    def _bg_analyze(upload_id: int):
        bg_db = SessionLocal()
        try:
            bg_upload = bg_db.query(Upload).filter(Upload.id == upload_id).first()
            if bg_upload:
                _run_analysis(bg_upload, bg_db)
        except Exception as e:
            print(f"[UPLOAD] Background analysis error for {upload_id}: {e}")
        finally:
            bg_db.close()

    threading.Thread(target=_bg_analyze, args=(upload.id,), daemon=True).start()

    return upload


@router.get("/health")
def upload_health(db: Session = Depends(get_db)):
    """Check upload system health — librosa, ffmpeg, disk space."""
    health = {"librosa": False, "ffmpeg": False, "upload_dir": UPLOAD_DIR, "upload_dir_exists": os.path.isdir(UPLOAD_DIR)}
    try:
        import librosa
        health["librosa"] = True
        health["librosa_version"] = librosa.__version__
    except ImportError:
        health["librosa_error"] = "not installed"
    try:
        _ensure_ffmpeg()
        import imageio_ffmpeg
        health["ffmpeg"] = True
        health["ffmpeg_path"] = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as e:
        health["ffmpeg_error"] = str(e)
    from sqlalchemy import func
    status_counts = db.query(Upload.status, func.count(Upload.id)).group_by(Upload.status).all()
    health["uploads"] = {s: c for s, c in status_counts}
    return health


@router.post("/retry-stuck")
def retry_stuck_uploads(db: Session = Depends(get_db)):
    """Retry all uploads stuck in 'pending' or 'analyzing' status."""
    stuck = db.query(Upload).filter(Upload.status.in_(["pending", "analyzing"])).all()
    retried = []
    for upload in stuck:
        try:
            _run_analysis(upload, db)
            retried.append({"id": upload.id, "status": "done"})
        except Exception as e:
            retried.append({"id": upload.id, "status": "error", "error": str(e)[:200]})
    return {"retried": len(retried), "results": retried}


@router.get("/{upload_id}", response_model=UploadResponse)
def get_upload(upload_id: int, db: Session = Depends(get_db)):
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    return upload


@router.post("/{upload_id}/analyze", response_model=AnalysisResponse)
def analyze_upload(upload_id: int, db: Session = Depends(get_db)):
    """Run or retry audio analysis on an upload."""
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")

    if upload.status == "published" and upload.features:
        return AnalysisResponse(upload_id=upload.id, status="published", features=upload.features)

    try:
        features = _run_analysis(upload, db)
        return AnalysisResponse(upload_id=upload.id, status="published", features=features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@router.post("/{upload_id}/play")
def record_play(
    upload_id: int,
    payload: dict = Body(default={}),
    db: Session = Depends(get_db),
):
    """Count a stream only after meaningful listening.

    Rule:
    - >=30 seconds listened, OR
    - for short tracks (<60s): >=50% listened
    """
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")

    listened_seconds = float(payload.get("listened_seconds") or 0)
    duration_sec = payload.get("duration_sec")
    try:
        duration_sec = float(duration_sec) if duration_sec is not None else None
    except Exception:
        duration_sec = None

    # Prefer DB duration; fallback to payload
    duration = float(upload.duration_sec) if upload.duration_sec else (duration_sec or 0)

    qualifies = False
    if listened_seconds >= 30:
        qualifies = True
    elif duration > 0 and duration < 60 and listened_seconds >= (duration * 0.5):
        qualifies = True

    if qualifies:
        upload.play_count = (upload.play_count or 0) + 1
        db.commit()

    return {
        "id": upload.id,
        "play_count": upload.play_count or 0,
        "counted": qualifies,
        "listened_seconds": listened_seconds,
        "duration_sec": duration,
    }


@router.get("/{upload_id}/status")
def upload_status(upload_id: int, db: Session = Depends(get_db)):
    """Check analysis status of an upload (for polling)."""
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    return {
        "id": upload.id,
        "status": upload.status,
        "error": getattr(upload, "error_message", None),
        "has_features": upload.features is not None,
    }


@router.delete("/{upload_id}", status_code=204)
def delete_upload(
    upload_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete an upload. Only the owner can delete."""
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    if upload.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your upload")
    # Delete file from disk
    if upload.file_path and os.path.exists(upload.file_path):
        try:
            os.remove(upload.file_path)
        except OSError:
            pass
    db.delete(upload)
    db.commit()
    from fastapi.responses import Response
    return Response(status_code=204)
