from fastapi import FastAPI
from app.database import engine, Base
from app.routes import auth, users, tracks, uploads, likes, onboarding, spotify, catalogs, recommendations, similarity

# Create all tables (dev only — use Alembic migrations in prod)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Music Platform API",
    description="Phase 3 — Recommendations, Underground Discovery, Deep Similarity Analysis.",
    version="0.3.0",
)


@app.get("/health")
def health_check():
    return {"status": "ok", "phase": 3}


# Auth (public)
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


@app.get("/")
def root():
    return {
        "app": "Music Platform",
        "phase": 3,
        "docs": "/docs",
        "features": [
            "JWT Authentication",
            "Spotify OAuth integration",
            "Onboarding (goals + genre tree)",
            "Catalogs & Playlists",
            "Track lookup & audio analysis (librosa)",
            "File uploads (MP3/WAV/FLAC/OGG)",
            "Likes & listen history",
            "Similar track recommendations",
            "Personalized 'For You' feed",
            "Underground artist discovery (popularity filter)",
            "Deep similarity breakdown (BPM, key, energy, mood, timbre, 808s)",
            "Radar charts + comparison data for frontend",
        ],
    }
