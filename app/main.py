from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from app.database import engine, Base
import os
from app.routes import (
    auth, users, tracks, uploads, likes, onboarding, spotify,
    catalogs, recommendations, similarity, stats,
    advanced_analysis, voice_search, ask_music, leaderboard,
    artist_studio, deezer, profiles, audiomack, integrations,
)

# Create all tables (dev only — use Alembic migrations in prod)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Music Platform API",
    description="Phase 5 — Advanced Analysis, Voice Search, Ask Music AI Search Bar.",
    version="0.5.0",
)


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
