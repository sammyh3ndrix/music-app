from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track
from app.auth import get_current_user
import os
import uuid
import httpx

router = APIRouter(prefix="/voice", tags=["voice search"])

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")


@router.post("/search")
async def voice_search(
    file: UploadFile = File(..., description="Audio recording of voice query (WAV/WEBM/OGG)"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Voice search — record a query like "show me Drake's top songs"
    or "find something similar to Uzi Vert".
    
    Accepts audio file, transcribes it, then processes the query.
    
    For production: integrate with OpenAI Whisper API or Google Speech-to-Text.
    For now: uses local transcription or returns instructions.
    """
    allowed = {"audio/wav", "audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/x-wav"}
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail=f"Unsupported audio type: {file.content_type}. Use WAV, WEBM, or OGG.")

    # Save the audio file
    ext = _get_extension(file.content_type)
    filename = f"voice_{uuid.uuid4().hex}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    content = await file.read()
    with open(filepath, "wb") as f:
        f.write(content)

    # Try local whisper transcription
    transcript = None
    try:
        transcript = _transcribe_local(filepath)
    except Exception:
        pass

    if not transcript:
        return {
            "status": "transcription_failed",
            "audio_saved": filepath,
            "message": "Could not transcribe audio. Check OPENAI_API_KEY or try again.",
            "manual_alternative": "Use the text search endpoints instead: /voice/search/text?query=your+query",
        }

    # Process the transcript as a search query
    results = _process_voice_query(transcript, user, db)

    return {
        "status": "success",
        "transcript": transcript,
        "query_type": results.get("type"),
        "results": results.get("data"),
    }


@router.post("/search/text")
def voice_search_text(
    query: str = Query(..., description="Text query (simulates voice input)"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Text-based search that mimics voice queries.
    Use this as the voice search fallback or for testing.
    
    Examples:
    - "find songs like Headlines by Drake"
    - "show me my top artists"
    - "search for Travis Scott"
    - "what's my most played genre"
    - "find underground artists like Uzi"
    """
    results = _process_voice_query(query, user, db)
    return {
        "status": "success",
        "query": query,
        "query_type": results.get("type"),
        "results": results.get("data"),
    }


def _transcribe_local(filepath: str) -> str:
    """Transcribe audio using OpenAI Whisper API (cloud). Falls back to local whisper if no API key."""
    api_key = os.getenv("OPENAI_API_KEY", "")
    if api_key:
        try:
            with open(filepath, "rb") as audio_file:
                resp = httpx.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    files={"file": (os.path.basename(filepath), audio_file)},
                    data={"model": "whisper-1"},
                    timeout=30,
                )
            if resp.status_code == 200:
                return resp.json().get("text", "").strip()
            else:
                print(f"[VOICE] Whisper API error {resp.status_code}: {resp.text[:200]}")
        except Exception as e:
            print(f"[VOICE] Whisper API call failed: {e}")
    # Fallback to local whisper
    try:
        import whisper
        model = whisper.load_model("base")
        result = model.transcribe(filepath)
        return result.get("text", "").strip()
    except ImportError:
        raise Exception("No transcription available: OPENAI_API_KEY not set and local whisper not installed")


def _process_voice_query(query: str, user: User, db: Session) -> dict:
    """Parse natural language query and route to the right action."""
    q = query.lower().strip()

    # Search for a song or artist
    if any(kw in q for kw in ["search", "find", "look up", "play", "show me"]):
        # Extract the search term (everything after the keyword)
        search_term = q
        for kw in ["search for", "search", "find me", "find", "look up", "play", "show me"]:
            if kw in q:
                search_term = q.split(kw, 1)[-1].strip()
                break

        # Check if it's a "similar to" query
        if "similar to" in q or "like" in q:
            for phrase in ["similar to", "like", "sounds like"]:
                if phrase in search_term:
                    search_term = search_term.split(phrase, 1)[-1].strip()
                    break

            # Search DB first
            track = db.query(Track).filter(
                Track.title.ilike(f"%{search_term}%") | Track.artist.ilike(f"%{search_term}%")
            ).first()

            if track:
                return {
                    "type": "similar_search",
                    "data": {
                        "action": f"GET /recommendations/similar/track/{track.id}",
                        "seed_track": {"id": track.id, "title": track.title, "artist": track.artist},
                        "message": f"Found '{track.title}' by {track.artist}. Use the similar endpoint to find matches.",
                    },
                }

            return {
                "type": "similar_search",
                "data": {
                    "action": f"GET /spotify/search?q={search_term}&type=track",
                    "message": f"Searching Spotify for '{search_term}' — save the track first, then find similar ones.",
                },
            }

        # Regular search — try Spotify
        if user.spotify_linked and user.spotify_access_token:
            try:
                headers = {"Authorization": f"Bearer {user.spotify_access_token}"}
                resp = httpx.get(
                    f"https://api.spotify.com/v1/search?q={search_term}&type=track,artist&limit=5",
                    headers=headers,
                )
                if resp.status_code == 200:
                    return {"type": "spotify_search", "data": resp.json()}
            except:
                pass

        # Fallback: search local DB
        tracks = db.query(Track).filter(
            Track.title.ilike(f"%{search_term}%") | Track.artist.ilike(f"%{search_term}%")
        ).limit(10).all()

        return {
            "type": "local_search",
            "data": {
                "query": search_term,
                "results": [{"id": t.id, "title": t.title, "artist": t.artist} for t in tracks],
            },
        }

    # Stats queries
    if any(kw in q for kw in ["stats", "top artist", "top track", "most played", "my genre", "taste"]):
        return {
            "type": "stats",
            "data": {
                "action": "GET /stats/combined/taste-profile",
                "message": "Use the stats endpoints to see your listening data.",
                "endpoints": [
                    "/stats/spotify/top-artists",
                    "/stats/spotify/top-tracks",
                    "/stats/spotify/genre-progression",
                    "/stats/combined/taste-profile",
                ],
            },
        }

    # Underground discovery
    if any(kw in q for kw in ["underground", "hidden gem", "discover", "unknown artist"]):
        return {
            "type": "underground",
            "data": {
                "action": "GET /recommendations/underground",
                "message": "Use the underground endpoint with a seed track or your liked tracks.",
            },
        }

    # Default: treat as search
    return {
        "type": "general_search",
        "data": {
            "action": f"GET /spotify/search?q={query}&type=track",
            "message": f"Searching for: {query}",
        },
    }


def _get_extension(content_type: str) -> str:
    ext_map = {
        "audio/wav": ".wav",
        "audio/x-wav": ".wav",
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/mpeg": ".mp3",
        "audio/mp4": ".m4a",
    }
    return ext_map.get(content_type, ".wav")
