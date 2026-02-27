from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Catalog, Playlist, PlaylistItem
from app.auth import get_current_user
from app.schemas import CatalogCreate, CatalogResponse, PlaylistCreate, PlaylistResponse, PlaylistItemAdd

router = APIRouter(prefix="/catalogs", tags=["catalogs"])


@router.post("/", response_model=CatalogResponse)
def create_catalog(req: CatalogCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    catalog = Catalog(user_id=user.id, name=req.name, description=req.description, icon=req.icon)
    db.add(catalog)
    db.commit()
    db.refresh(catalog)
    return catalog


@router.get("/", response_model=list[CatalogResponse])
def list_catalogs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Catalog).filter(Catalog.user_id == user.id).all()


@router.get("/{catalog_id}", response_model=CatalogResponse)
def get_catalog(catalog_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    catalog = db.query(Catalog).filter(Catalog.id == catalog_id, Catalog.user_id == user.id).first()
    if not catalog:
        raise HTTPException(status_code=404, detail="Catalog not found")
    return catalog


@router.delete("/{catalog_id}")
def delete_catalog(catalog_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    catalog = db.query(Catalog).filter(Catalog.id == catalog_id, Catalog.user_id == user.id).first()
    if not catalog:
        raise HTTPException(status_code=404, detail="Catalog not found")
    db.delete(catalog)
    db.commit()
    return {"status": "deleted"}


# --- Playlists within catalogs ---

@router.post("/{catalog_id}/playlists", response_model=PlaylistResponse)
def create_playlist(catalog_id: int, req: PlaylistCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    catalog = db.query(Catalog).filter(Catalog.id == catalog_id, Catalog.user_id == user.id).first()
    if not catalog:
        raise HTTPException(status_code=404, detail="Catalog not found")
    playlist = Playlist(catalog_id=catalog_id, user_id=user.id, name=req.name, description=req.description, cover_image=req.cover_image, is_public=req.is_public)
    db.add(playlist)
    db.commit()
    db.refresh(playlist)
    return playlist


@router.get("/{catalog_id}/playlists", response_model=list[PlaylistResponse])
def list_playlists(catalog_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Playlist).filter(Playlist.catalog_id == catalog_id, Playlist.user_id == user.id).all()


@router.post("/{catalog_id}/playlists/{playlist_id}/items")
def add_to_playlist(catalog_id: int, playlist_id: int, req: PlaylistItemAdd, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id, Playlist.catalog_id == catalog_id, Playlist.user_id == user.id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    item = PlaylistItem(playlist_id=playlist_id, track_id=req.track_id, upload_id=req.upload_id, position=req.position)
    db.add(item)
    db.commit()
    return {"status": "added"}


@router.get("/{catalog_id}/playlists/{playlist_id}/items")
def get_playlist_items(catalog_id: int, playlist_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id, Playlist.catalog_id == catalog_id, Playlist.user_id == user.id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return db.query(PlaylistItem).filter(PlaylistItem.playlist_id == playlist_id).order_by(PlaylistItem.position).all()

