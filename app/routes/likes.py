from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Like, ListenHistory

router = APIRouter(tags=["engagement"])


@router.post("/likes")
def like_item(user_id: int, track_id: int = None, upload_id: int = None, db: Session = Depends(get_db)):
    if not track_id and not upload_id:
        raise HTTPException(status_code=400, detail="Provide track_id or upload_id")
    like = Like(user_id=user_id, track_id=track_id, upload_id=upload_id)
    db.add(like)
    db.commit()
    return {"status": "liked"}


@router.delete("/likes")
def unlike_item(user_id: int, track_id: int = None, upload_id: int = None, db: Session = Depends(get_db)):
    q = db.query(Like).filter(Like.user_id == user_id)
    if track_id:
        q = q.filter(Like.track_id == track_id)
    if upload_id:
        q = q.filter(Like.upload_id == upload_id)
    like = q.first()
    if not like:
        raise HTTPException(status_code=404, detail="Like not found")
    db.delete(like)
    db.commit()
    return {"status": "unliked"}


@router.get("/likes/{user_id}")
def get_user_likes(user_id: int, db: Session = Depends(get_db)):
    return db.query(Like).filter(Like.user_id == user_id).all()


@router.post("/history")
def log_listen(user_id: int, track_id: int = None, upload_id: int = None, db: Session = Depends(get_db)):
    entry = ListenHistory(user_id=user_id, track_id=track_id, upload_id=upload_id)
    db.add(entry)
    db.commit()
    return {"status": "logged"}


@router.get("/listen-history/{user_id}")
def get_user_history(user_id: int, skip: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    return db.query(ListenHistory).filter(
        ListenHistory.user_id == user_id
    ).order_by(ListenHistory.listened_at.desc()).offset(skip).limit(limit).all()
