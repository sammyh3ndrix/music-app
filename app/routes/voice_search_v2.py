from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
import os
import tempfile

router = APIRouter(prefix="/search", tags=["voice search v2"])

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


@router.post("/voice-v2")
async def voice_search(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Voice search: Whisper transcription -> AI search pipeline."""
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="OpenAI not configured")

    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Max 25MB")

    print(f"[VOICE V2] Transcribing {len(content)} bytes")

    try:
        from openai import OpenAI
        client = OpenAI(api_key=OPENAI_API_KEY)

        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        with open(tmp_path, "rb") as audio_file:
            transcript = client.audio.transcriptions.create(model="whisper-1", file=audio_file, response_format="text")

        os.unlink(tmp_path)
        transcription = transcript.strip() if isinstance(transcript, str) else str(transcript).strip()
        print(f"[VOICE V2] Transcribed: {transcription}")

        if not transcription:
            return {"transcription": "", "results": None, "message": "Could not understand audio"}

        # Pipe to ask_music via internal HTTP call
        import httpx
        async with httpx.AsyncClient(timeout=30) as http:
            resp = await http.get(f"http://localhost:8000/ask/music", params={"q": transcription},
                headers={"Authorization": f"Bearer {getattr(user, '_raw_token', '')}"})
            search_results = resp.json() if resp.status_code == 200 else None

        return {"transcription": transcription, "results": search_results}

    except Exception as e:
        print(f"[VOICE V2] Error: {e}")
        raise HTTPException(status_code=500, detail=f"Voice search failed: {str(e)}")
