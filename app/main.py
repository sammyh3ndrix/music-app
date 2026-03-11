from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
import os
import time
import uuid
import json
from collections import defaultdict, deque
from apscheduler.schedulers.background import BackgroundScheduler
from app.services.background_jobs import refresh_provider_tokens_job
from app.routes import (
    youtube as youtube_router,
    auth, users, tracks, uploads, likes, onboarding, spotify,
    catalogs, recommendations, similarity, stats,
    advanced_analysis, voice_search, ask_music, leaderboard,
    artist_studio, deezer, profiles, audiomack, integrations, playlists, chat, integration_health, search_index, ask_v2, leads,
    billboard_charts,
)

# Create all tables (dev only — use Alembic migrations in prod)
Base.metadata.create_all(bind=engine)

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

app = FastAPI(
    title="Music Platform API",
    description="Phase 5 — Advanced Analysis, Voice Search, Ask Music AI Search Bar.",
    version="0.5.0",
    redirect_slashes=False,
)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS: read allowed origins from ALLOWED_ORIGINS env var (comma-separated)
# Falls back to localhost for dev if not set
_allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Structured logging + error tracking middleware
from app.middleware.logging import (
    RequestLoggingMiddleware, ErrorTrackingMiddleware,
    setup_structured_logging, get_error_tracker, set_error_tracker,
)
setup_structured_logging()
_err_tracker = ErrorTrackingMiddleware(app)
set_error_tracker(_err_tracker)
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(ErrorTrackingMiddleware)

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
app.mount("/uploaded-files", StaticFiles(directory=uploads_dir), name="uploads")


@app.get("/health")
def health_check():
    return {"status": "ok", "phase": 5}


@app.get("/monitoring/errors")
def error_stats():
    tracker = get_error_tracker()
    if not tracker:
        return {"error_counts": {}, "recent_errors": [], "total_requests": 0}
    return {
        "error_counts": tracker.error_counts,
        "recent_errors": tracker.recent_errors[-20:],
        "total_requests": tracker.total_requests,
    }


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

# Domain sub-routers (split from ask_music monolith)
from app.routes import ask_search, ask_discovery, ask_analytics, ask_social, ask_editorial
app.include_router(ask_search.router)
app.include_router(ask_discovery.router)
app.include_router(ask_analytics.router)
app.include_router(ask_social.router)
app.include_router(ask_editorial.router)

# Embeddings (semantic search)
from app.routes import embeddings as embeddings_router
app.include_router(embeddings_router.router)

# User behavior events + personalized recs
from app.routes import events as events_router
app.include_router(events_router.router)

# Listening History
from app.routes import history as history_router
app.include_router(history_router.router)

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
from app.routes import public_playlists
app.include_router(public_playlists.router)
app.include_router(playlists.router)
app.include_router(chat.router)
app.include_router(integration_health.router)
app.include_router(search_index.router)
app.include_router(ask_v2.router)
app.include_router(leads.router)

# RAG — Retrieval-Augmented Generation
from app.routes import rag as rag_router
app.include_router(rag_router.router)

# Dynamic Playlist Generation
from app.routes import dynamic_playlist as dynamic_playlist_router
app.include_router(dynamic_playlist_router.router)

# Notifications
from app.routes import notifications as notifications_router
app.include_router(notifications_router.router)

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
_LATENCY_SAMPLES = defaultdict(lambda: deque(maxlen=300))
_ASK_CACHE = {}
_ASK_CACHE_TTL_SEC = 600

def _pct(vals, p):
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = max(0, min(len(s) - 1, int(round((p / 100.0) * (len(s) - 1)))))
    return float(s[idx])

@app.middleware("http")
async def request_guard(request: Request, call_next):
    started_at = time.time()
    req_id = str(uuid.uuid4())
    path = request.url.path
    ip = request.client.host if request.client else "unknown"
    key = f"{ip}:{path}"

    # GET /ask* response cache (short TTL, user/query scoped)
    if request.method == "GET" and (path == "/ask" or path.startswith("/ask/")):
        try:
            qv = request.query_params.get("q", "").strip().lower()
            if qv:
                auth_hint = request.headers.get("authorization", "")[:48]
                ck = f"{path}|{qv}|{auth_hint}"
                cached = _ASK_CACHE.get(ck)
                now_ts = time.time()
                if cached and cached["exp"] > now_ts:
                    from fastapi.responses import JSONResponse
                    resp = JSONResponse(status_code=cached.get("status", 200), content=cached["data"])
                    resp.headers["X-Request-ID"] = req_id
                    resp.headers["X-Cache"] = "ask-hit"
                    return resp
                elif cached:
                    _ASK_CACHE.pop(ck, None)
        except Exception:
            pass

    # --- Pre-request: auto-refresh Spotify token if expired ---
    # Only for authenticated API routes (not auth, health, static)
    if not any(path.startswith(p) for p in ["/auth", "/health", "/uploads/", "/docs", "/openapi"]):
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            try:
                import jwt as _jwt
                token = auth_header.split(" ", 1)[1]
                payload = _jwt.decode(token, os.getenv("SECRET_KEY", "music-platform-super-secret-key-change-me-2026"), algorithms=["HS256"], options={"verify_exp": True})
                user_id = int(payload.get("sub", 0))
                if user_id:
                    from app.database import SessionLocal as _SL
                    from app.models import User as _U
                    from datetime import datetime as _dt, timezone as _tz
                    _db = _SL()
                    try:
                        _user = _db.query(_U).filter(_U.id == user_id).first()
                        if _user and _user.spotify_linked and _user.spotify_expires_at:
                            exp = _user.spotify_expires_at
                            if hasattr(exp, 'tzinfo') and exp.tzinfo is None:
                                exp = exp.replace(tzinfo=_tz.utc)
                            if (exp - _dt.now(_tz.utc)).total_seconds() < 300:  # refresh if <5 min left
                                from app.services.token_lifecycle import refresh_spotify
                                if refresh_spotify(_user, os.getenv("SPOTIFY_CLIENT_ID", ""), os.getenv("SPOTIFY_CLIENT_SECRET", "")):
                                    _db.commit()
                                    print(f"[MIDDLEWARE] Auto-refreshed Spotify token for user {user_id}")
                    finally:
                        _db.close()
            except Exception:
                pass  # don't break the request if refresh fails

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

    # --- Rate limit on AI endpoints (protect OpenAI credits) ---
    if any(path.startswith(p) for p in ["/ask", "/recommendations/mood", "/playlist/generate", "/search/voice"]):
        now = time.time()
        ai_key = f"ai:{ip}"
        q = _RATE_BUCKETS[ai_key]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= 30:  # 30 AI req/min per IP
            from fastapi.responses import JSONResponse
            return JSONResponse(status_code=429, content={"detail": "AI rate limit exceeded. Try again in a minute.", "request_id": req_id})
        q.append(now)

    response = await call_next(request)
    response.headers["X-Request-ID"] = req_id

    # lightweight endpoint latency tracking (p50/p95)
    dur_ms = (time.time() - started_at) * 1000.0
    bucket = path
    samples = _LATENCY_SAMPLES[bucket]
    samples.append(dur_ms)
    if len(samples) % 25 == 0:  # periodic log
        p50 = _pct(list(samples), 50)
        p95 = _pct(list(samples), 95)
        print(f"[LATENCY] {bucket} n={len(samples)} p50={p50:.0f}ms p95={p95:.0f}ms last={dur_ms:.0f}ms")

    # Save GET /ask* responses to short-lived cache
    if request.method == "GET" and response.status_code == 200 and (path == "/ask" or path.startswith("/ask/")):
        try:
            qv = request.query_params.get("q", "").strip().lower()
            if qv and hasattr(response, "body") and response.body:
                auth_hint = request.headers.get("authorization", "")[:48]
                ck = f"{path}|{qv}|{auth_hint}"
                data = json.loads(response.body.decode("utf-8"))
                _ASK_CACHE[ck] = {"exp": time.time() + _ASK_CACHE_TTL_SEC, "data": data, "status": response.status_code}
                # opportunistic cleanup
                if len(_ASK_CACHE) > 500:
                    now_ts = time.time()
                    stale = [k for k, v in _ASK_CACHE.items() if v.get("exp", 0) <= now_ts]
                    for k in stale[:200]:
                        _ASK_CACHE.pop(k, None)
        except Exception:
            pass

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
from app.routes import breakout, voice_search_v2, taste_compare, samples, mood_recs, lyrics_analysis, breakout_signals

app.include_router(audio_fingerprint.router)   # POST /audio/identify
app.include_router(cross_trending.router)       # GET /trending/unified
app.include_router(taste_graph.router)          # GET /taste/graph, /taste/query
app.include_router(smart_playlist.router)       # POST /playlist/generate
app.include_router(breakout.router)             # GET /breakout/detect
app.include_router(breakout_signals.router)     # GET /signals/breakout, POST /signals/scan
app.include_router(voice_search_v2.router)      # POST /search/voice-v2
app.include_router(taste_compare.router)        # GET /taste/compare/{a}/{b}
app.include_router(samples.router)              # GET /samples/detect/{track}/{artist}

from app.routes import labs_engine
app.include_router(labs_engine.router)          # GET /labs/sound-dna, /labs/breakout, /labs/signal-feed, etc.
app.include_router(mood_recs.router)            # GET /recommendations/mood
app.include_router(lyrics_analysis.router)      # GET /lyrics/analyze/{track}/{artist}

from app.routes import personalized_discover
app.include_router(personalized_discover.router)  # GET /discover/for-you, /discover/explore-artists, /discover/genre-adjacent

from app.routes import visualizations as viz_router
app.include_router(viz_router.router)  # GET /viz/upload/{id}/{type}, /viz/types
app.include_router(billboard_charts.router)  # GET /billboard/chart, /billboard/available
