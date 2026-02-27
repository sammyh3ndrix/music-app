from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth import get_current_user
from app.models import User, Playlist, PlaylistItem
from sqlalchemy import text

router = APIRouter(prefix="/search-index", tags=["search-index"])


@router.post("/rebuild")
def rebuild_index(user=Depends(get_current_user), db: Session = Depends(get_db)):
    # require authenticated user; could be admin-gated later
    db.execute(text("CREATE VIRTUAL TABLE IF NOT EXISTS profile_search USING fts5(username, display_name, bio, profile_picture, public_playlists)"))
    db.execute(text("CREATE VIRTUAL TABLE IF NOT EXISTS playlist_search USING fts5(name, description, creator, cover_image, genre, mood, popularity)"))
    db.execute(text("DELETE FROM profile_search"))
    db.execute(text("DELETE FROM playlist_search"))

    users = db.query(User).filter(User.is_public == True).all()
    for u in users:
        cnt = db.query(Playlist).filter(Playlist.user_id == u.id, ((Playlist.visibility == "public") | (Playlist.is_public == True))).count()
        db.execute(text("INSERT INTO profile_search(username,display_name,bio,profile_picture,public_playlists) VALUES (:u,:d,:b,:p,:c)"), {"u": u.username or "", "d": u.display_name or "", "b": u.bio or "", "p": (u.profile_picture or u.avatar_url or ""), "c": str(cnt)})

    playlists = db.query(Playlist).filter((Playlist.visibility == "public") | (Playlist.is_public == True)).all()
    for p in playlists:
        owner = db.query(User).filter(User.id == p.user_id, User.is_public == True).first()
        if not owner:
            continue
        # aggregate mood/genre/popularity from items
        items = db.query(PlaylistItem).filter(PlaylistItem.playlist_id == p.id).all()
        genre = next((i.genre for i in items if i.genre), "") if items else ""
        mood = next((i.mood for i in items if i.mood), "") if items else ""
        pop_vals = [i.popularity for i in items if isinstance(i.popularity, int)]
        pop = str(int(sum(pop_vals)/len(pop_vals))) if pop_vals else ""
        db.execute(text("INSERT INTO playlist_search(name,description,creator,cover_image,genre,mood,popularity) VALUES (:n,:d,:c,:img,:g,:m,:p)"), {"n": p.name or "", "d": p.description or "", "c": owner.username or "", "img": p.cover_image or "", "g": genre, "m": mood, "p": pop})

    db.commit()
    return {"status": "ok"}
