"""Embeddings endpoints for semantic/mood/vibe search."""
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.database import get_db
from app.auth import get_current_user
from app.models import User, Track

router = APIRouter(prefix="/embeddings", tags=["embeddings"])


class SearchRequest(BaseModel):
    query: str
    top_k: int = 20


@router.post("/search")
def embedding_search(body: SearchRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Search tracks using semantic embeddings."""
    from app.services.embeddings import search, get_index_count

    count = get_index_count()
    if count == 0:
        return {"results": [], "message": "No embeddings indexed yet. Call POST /embeddings/index first.", "indexed": 0}

    results = search(body.query, top_k=body.top_k)

    # Enrich results with track details from DB
    enriched = []
    for r in results:
        track = db.query(Track).filter(Track.id == r["track_id"]).first()
        if track:
            enriched.append({
                "track_id": track.id,
                "title": track.title,
                "artist": track.artist,
                "album": track.album,
                "artwork_url": track.artwork_url,
                "spotify_id": track.provider_id,
                "popularity": track.popularity,
                "score": r["score"],
            })

    return {"results": enriched, "query": body.query, "indexed": count}


def _run_indexing(db_url: str):
    """Background task to index all tracks."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    engine = create_engine(db_url, connect_args={"check_same_thread": False} if "sqlite" in db_url else {})
    Session = sessionmaker(bind=engine)
    session = Session()

    try:
        tracks = session.query(Track).all()
        track_dicts = []
        for t in tracks:
            genre = ""
            if t.features:
                import json
                try:
                    feats = json.loads(t.features) if isinstance(t.features, str) else t.features
                    genre = feats.get("genre", "")
                except Exception:
                    pass
            track_dicts.append({
                "id": t.id,
                "title": t.title or "",
                "artist": t.artist or "",
                "genre": genre,
                "album": t.album or "",
            })

        from app.services.embeddings import index_tracks
        count = index_tracks(track_dicts)
        print(f"[EMBEDDINGS] Indexed {count} tracks")
    finally:
        session.close()


@router.post("/index")
def index_embeddings(background_tasks: BackgroundTasks, user: User = Depends(get_current_user)):
    """Generate embeddings for all tracks in the database (runs in background)."""
    from app.database import DATABASE_URL
    background_tasks.add_task(_run_indexing, DATABASE_URL)
    return {"status": "indexing_started", "message": "Embedding generation started in background."}


@router.get("/stats")
def embedding_stats(user: User = Depends(get_current_user)):
    """Get embedding index stats."""
    from app.services.embeddings import get_index_count
    return {"indexed_tracks": get_index_count()}
