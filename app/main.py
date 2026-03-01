from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from app.database import engine, Base
import os
import time
import uuid
from collections import defaultdict, deque
from apscheduler.schedulers.background import BackgroundScheduler
from app.services.background_jobs import refresh_provider_tokens_job
from app.routes import (
    youtube as youtube_router,
    auth, users, tracks, uploads, likes, onboarding, spotify,
    catalogs, recommendations, similarity, stats,
    advanced_analysis, voice_search, ask_music, leaderboard,
    artist_studio, deezer, profiles, audiomack, integrations, playlists, chat, integration_health, search_index, ask_v2,
)

# Create all tables (dev only — use Alembic migrations in prod)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Music Platform API",
    description="Phase 5 — Advanced Analysis, Voice Search, Ask Music AI Search Bar.",
    version="0.5.0",
)


_scheduler = BackgroundScheduler(timezone="UTC")

@app.on_event("startup")
def _start_scheduler():
    if not _scheduler.running:
        _scheduler.add_job(refresh_provider_tokens_job, "interval", minutes=15, id="refresh_provider_tokens", replace_existing=True)
        _scheduler.start()

@app.on_event("shutdown")
def _stop_scheduler():
    if _scheduler.running:
        _scheduler.shutdown(wait=False)


# Serve uploaded files (avatars, etc.)
uploads_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(uploads_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")


@app.get("/health")
def health_check():
    return {"status": "ok", "phase": 5}


# Auth
app.include_router(auth.router)

# Onboarding
app.include_router(onboarding.router)

# Spotify
app.include_router(spotify.router)

# Core
app.include_router(users.router)
app.include_router(tracks.router)
app.include_router(uploads.router)
app.include_router(likes.router)
app.include_router(catalogs.router)

# Recommendations & Similarity
app.include_router(recommendations.router)
app.include_router(similarity.router)

# Stats
app.include_router(stats.router)

# Advanced Analysis
app.include_router(advanced_analysis.router)

# Voice & AI Search
app.include_router(voice_search.router)
app.include_router(ask_music.router)

# Leaderboard
app.include_router(leaderboard.router)

# Artist Studio
app.include_router(artist_studio.router)

# Deezer
app.include_router(deezer.router)

# Profiles
app.include_router(profiles.router)

# Audiomack
app.include_router(audiomack.router)

# Integrations
app.include_router(integrations.router)

# Playlists + Chat
app.include_router(playlists.router)
app.include_router(chat.router)
app.include_router(integration_health.router)
app.include_router(search_index.router)
app.include_router(ask_v2.router)

# Lyrics + Concerts
from app.routes import lyrics as lyrics_router
from app.routes import concerts as concerts_router
app.include_router(lyrics_router.router)
app.include_router(concerts_router.router)


@app.get("/")
def root():
    return {
        "app": "Music Platform",
        "phase": 5,
        "docs": "/docs",
        "features": [
            "JWT Authentication",
            "Spotify OAuth",
            "Onboarding (goals + genre tree)",
            "Catalogs & Playlists",
            "Audio analysis (librosa)",
            "File uploads (MP3/WAV/FLAC/OGG)",
            "Likes & listen history",
            "Similar track recommendations",
            "For You personalized feed",
            "Underground artist discovery",
            "Deep similarity breakdown",
            "Spotify stats dashboard",
            "Genre progression over time",
            "Cross-platform taste profile",
            "Deep track analysis (BPM, key, energy, mood, 808s, timbre)",
            "Advanced side-by-side comparison",
            "Voice search (audio upload → transcribe → search)",
            "Ask Music — natural language search bar",
        ],
    }


# lightweight request-id + rate limit middleware (in-memory)
_RATE_BUCKETS = defaultdict(deque)

@app.middleware("http")
async def request_guard(request: Request, call_next):
    req_id = str(uuid.uuid4())
    path = request.url.path
    ip = request.client.host if request.client else "unknown"
    key = f"{ip}:{path}"

    # stricter limits on sensitive endpoints
    if path.startswith("/auth") or path.startswith("/chat") or path.startswith("/playlists"):
        now = time.time()
        q = _RATE_BUCKETS[key]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= 120:  # 120 req/min per ip+path
            from fastapi.responses import JSONResponse
            return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded", "request_id": req_id})
        q.append(now)

    response = await call_next(request)
    response.headers["X-Request-ID"] = req_id
    return response
app.include_router(youtube_router.router)

from app.routes import genius as genius_router
app.include_router(genius_router.router)
from app.routes import music_features as features_router
app.include_router(features_router.router)
from app.routes import shazam as shazam_router
app.include_router(shazam_router.router)

# === NEW FEATURES (Industry-Breaking) ===
from app.routes import audio_fingerprint, cross_trending, taste_graph, smart_playlist
from app.routes import breakout, voice_search_v2, taste_compare, samples, mood_recs, lyrics_analysis

app.include_router(audio_fingerprint.router)   # POST /audio/identify
app.include_router(cross_trending.router)       # GET /trending/unified
app.include_router(taste_graph.router)          # GET /taste/graph, /taste/query
app.include_router(smart_playlist.router)       # POST /playlist/generate
app.include_router(breakout.router)             # GET /breakout/detect
app.include_router(voice_search_v2.router)      # POST /search/voice-v2
app.include_router(taste_compare.router)        # GET /taste/compare/{a}/{b}
app.include_router(samples.router)              # GET /samples/detect/{track}/{artist}
app.include_router(mood_recs.router)            # GET /recommendations/mood
app.include_router(lyrics_analysis.router)      # GET /lyrics/analyze/{track}/{artist}
