# Music Platform API

A music analysis, recommendation, and discovery platform built with FastAPI.

## Features (Phase 1-3)
- JWT Authentication (register/login)
- Spotify OAuth integration (search, track import, top tracks)
- Onboarding flow (goals + genre/subgenre tree)
- User catalogs & playlists
- File uploads (MP3/WAV/FLAC/OGG)
- Audio analysis with librosa (BPM, key, energy, brightness, MFCCs)
- Similar track recommendations
- Personalized "For You" feed
- Underground artist discovery (popularity filter)
- Deep similarity breakdown with radar chart data

## Tech Stack
- **Backend:** Python 3.14 + FastAPI
- **Database:** SQLite (dev) / PostgreSQL (prod)
- **Audio Analysis:** librosa, NumPy
- **Auth:** JWT (PyJWT) + bcrypt

## Setup
```bash
cd music-app
pip install -r requirements.txt
cp .env.example .env  # fill in your keys
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

## API Docs
http://localhost:8000/docs

## Roadmap
- Phase 4: Stats dashboards (Spotify, Apple Music, SoundCloud)
- Phase 5: Advanced analysis + voice search
- Phase 6: Sheet music + pitch/transpose
- Phase 7: Streaming + artist tools
- Phase 8: Frontend (React/Next.js)
