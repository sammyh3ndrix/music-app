from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Upload
from app.schemas import UploadResponse, AnalysisResponse
from dotenv import load_dotenv
import os
import uuid
import aiofiles

load_dotenv()
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

router = APIRouter(prefix="/uploads", tags=["uploads"])

ALLOWED_TYPES = {"audio/mpeg", "audio/wav", "audio/x-wav", "audio/flac", "audio/ogg"}


def _run_analysis(upload: Upload, db: Session):
    """Run audio analysis on an upload in-place. Returns features dict."""
    upload.status = "analyzing"
    db.commit()

    try:
        import librosa
        import numpy as np

        y, sr = librosa.load(upload.file_path, sr=22050, mono=True)
        duration = float(librosa.get_duration(y=y, sr=sr))

        # BPM
        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
        bpm = float(tempo) if not hasattr(tempo, '__len__') else float(tempo[0])

        # Key estimation via chroma
        chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
        key_names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
        key_idx = int(np.argmax(np.mean(chroma, axis=1)))
        key = key_names[key_idx]

        # Energy (RMS)
        rms = librosa.feature.rms(y=y)
        energy = float(np.mean(rms))

        # Spectral centroid (brightness)
        centroid = librosa.feature.spectral_centroid(y=y, sr=sr)
        brightness = float(np.mean(centroid))

        # Zero crossing rate
        zcr = librosa.feature.zero_crossing_rate(y)
        zero_crossing = float(np.mean(zcr))

        # MFCCs (first 13)
        mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
        mfcc_means = [float(x) for x in np.mean(mfccs, axis=1)]

        # 808 detection: check for strong sub-bass energy (20-80 Hz)
        S = np.abs(librosa.stft(y))
        freqs = librosa.fft_frequencies(sr=sr)
        sub_bass_mask = (freqs >= 20) & (freqs <= 80)
        sub_bass_energy = float(np.mean(S[sub_bass_mask])) if sub_bass_mask.any() else 0.0
        total_energy = float(np.mean(S)) + 1e-10
        has_808 = (sub_bass_energy / total_energy) > 0.15

        # Mood estimation based on features
        if energy > 0.05 and bpm > 120:
            mood = "Energetic"
        elif energy > 0.03 and bpm > 100:
            mood = "Upbeat"
        elif energy < 0.02 and bpm < 90:
            mood = "Chill"
        elif energy < 0.015:
            mood = "Melancholic"
        else:
            mood = "Neutral"

        # Sentiment (simple heuristic from audio features)
        if brightness > 2000 and energy > 0.03:
            sentiment = "Positive"
        elif brightness < 1200 and energy < 0.02:
            sentiment = "Dark"
        elif brightness < 1500:
            sentiment = "Introspective"
        else:
            sentiment = "Balanced"

        features = {
            "bpm": round(bpm, 1),
            "key": key,
            "duration_sec": round(duration, 2),
            "energy": round(energy, 6),
            "brightness": round(brightness, 2),
            "zero_crossing_rate": round(zero_crossing, 6),
            "mfccs": mfcc_means,
            "sub_bass_energy": round(sub_bass_energy, 6),
        }

        upload.features = features
        upload.duration_sec = duration
        upload.mood = mood
        upload.has_808 = has_808
        upload.sentiment = sentiment
        upload.status = "done"
        db.commit()

        return features

    except Exception as e:
        upload.status = "error"
        db.commit()
        raise e


@router.post("/", response_model=UploadResponse)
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

    # Auto-analyze
    try:
        _run_analysis(upload, db)
        db.refresh(upload)
    except Exception:
        pass  # status will be "error", user can retry

    return upload


@router.get("/{upload_id}", response_model=UploadResponse)
def get_upload(upload_id: int, db: Session = Depends(get_db)):
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")
    return upload


@router.post("/{upload_id}/analyze", response_model=AnalysisResponse)
def analyze_upload(upload_id: int, db: Session = Depends(get_db)):
    """Run audio analysis on an upload."""
    upload = db.query(Upload).filter(Upload.id == upload_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Upload not found")

    if upload.status == "done" and upload.features:
        return AnalysisResponse(upload_id=upload.id, status="done", features=upload.features)

    try:
        features = _run_analysis(upload, db)
        return AnalysisResponse(upload_id=upload.id, status="done", features=features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
