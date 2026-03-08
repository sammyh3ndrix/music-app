# Music Platform

A full-stack music analysis, recommendation, and discovery platform.

## Features

### Phase 1-3 — Core Platform (Done)
- JWT authentication (register/login/refresh tokens)
- Spotify OAuth integration (search, track import, top tracks, playlist sync)
- Onboarding flow (goals + genre/subgenre tree)
- User catalogs & playlists (CRUD, collaboration, sharing, visibility)
- File uploads (MP3/WAV/FLAC/OGG)
- Audio analysis (BPM, key, energy, brightness, MFCCs)
- Likes & listen history
- Similar track recommendations
- Personalized "For You" feed
- Underground artist discovery (popularity filter)
- Deep similarity breakdown with radar chart data

### Phase 4 — Stats & Dashboards (Done)
- Spotify stats dashboard
- Genre progression over time
- Cross-platform taste profile
- Listening history tracking
- Leaderboards
- Cross-trending analytics

### Phase 5 — Advanced Analysis & AI (Done)
- Deep track analysis (BPM, key, energy, mood, 808s, timbre)
- Advanced side-by-side comparison
- Voice search (audio upload -> transcribe -> search)
- Ask Music — natural language AI search bar
- AI-powered artist summaries & similarity explanations
- RAG (Retrieval-Augmented Generation) engine
- Semantic embeddings search

### Phase 6 — Lyrics & Content (Done)
- Lyrics fetching & display (Genius integration)
- Lyrics analysis
- Music feature extraction
- Shazam-style audio fingerprinting
- Sample detection

### Phase 7 — Streaming & Artist Tools (Done)
- Artist studio dashboard
- Deezer integration
- Audiomack integration
- YouTube integration
- Cross-platform integration health monitoring
- Breakout artist detection & signal tracking
- Concert/event discovery

### Phase 8 — Frontend (Done)
- Next.js 15 + React 19 + TypeScript + Tailwind CSS 4
- Login / Register / Onboarding pages
- Dashboard with personalized feed
- Search with typeahead, AI mode, and enrichment cards
- Playlist management + AI playlist generation
- Stats & analytics views
- Track comparison page
- Artist profiles & underground discovery
- Labs (experimental features)
- Listening page with mini player, queue, and lyrics panel
- User profiles with public profile pages
- Chat / messages
- Notification system
- WebGL animated background
- Zustand state management

## Tech Stack

### Backend
- **Runtime:** Python 3.12 + FastAPI
- **Database:** SQLite (dev) / PostgreSQL (prod)
- **ORM:** SQLAlchemy + Alembic migrations
- **Audio Analysis:** librosa, NumPy, SoundFile
- **Auth:** JWT (PyJWT) + bcrypt
- **AI:** OpenAI API
- **External APIs:** Spotify, Deezer, Audiomack, YouTube, Genius, Shazam

### Frontend
- **Framework:** Next.js 15 (App Router)
- **UI:** React 19 + Tailwind CSS 4
- **State:** Zustand
- **3D:** Three.js (WebGL background)
- **Validation:** Zod

## Setup

### Backend
```bash
cd new-music-app

# Create and activate virtual environment
python -m venv venv
source venv/bin/activate  # Linux/macOS
# venv\Scripts\activate   # Windows

pip install -r requirements.txt
cp .env.example .env  # fill in your keys
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

The frontend runs on http://localhost:3000 and the backend API on http://localhost:8000.

### Environment Variables
Copy `.env.example` to `.env` and fill in:
- `SECRET_KEY` — JWT signing key (at least 32 chars)
- `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` — from [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
- `SPOTIFY_REDIRECT_URI` — defaults to `http://127.0.0.1:8000/spotify/callback`

## Troubleshooting

### `[Errno 98] Address already in use`
The server is already running in another terminal. Either switch to that terminal, or force-kill the existing process and restart:
```bash
fuser -k 8000/tcp
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

## API Docs
http://localhost:8000/docs (Swagger UI)
http://localhost:8000/redoc (ReDoc)
