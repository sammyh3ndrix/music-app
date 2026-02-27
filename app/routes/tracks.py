from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Track
from app.schemas import TrackResponse

router = APIRouter(prefix="/tracks", tags=["tracks"])


@router.get("/lookup", response_model=TrackResponse)
def lookup_track(
    provider: str = Query(..., description="spotify, apple, or soundcloud"),
    id: str = Query(..., description="Provider track ID"),
    db: Session = Depends(get_db),
):
    """Lookup a track by provider + ID. Returns from DB or placeholder for now."""
    track = db.query(Track).filter(
        Track.provider == provider, Track.provider_id == id
    ).first()

    if track:
        return track

    # Phase 2 will hit real APIs. For now, create a placeholder.
    track = Track(
        title=f"Track {id}",
        artist="Unknown Artist",
        provider=provider,
        provider_id=id,
    )
    db.add(track)
    db.commit()
    db.refresh(track)
    return track


@router.get("/{track_id}", response_model=TrackResponse)
def get_track(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail="Track not found")
    return track


@router.get("/", response_model=list[TrackResponse])
def list_tracks(skip: int = 0, limit: int = 20, db: Session = Depends(get_db)):
    return db.query(Track).offset(skip).limit(limit).all()
