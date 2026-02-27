from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.database import get_db
from app.auth import get_current_user
from app.models import User, Conversation, Message, MessageRead

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("/start")
def start_chat(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    username = (payload.get("username") or "").strip()
    if not username:
        raise HTTPException(status_code=422, detail="username required")

    other = db.query(User).filter(User.username == username).first()
    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    if other.id == user.id:
        raise HTTPException(status_code=422, detail="Cannot message yourself")

    c = db.query(Conversation).filter(
        or_(
            and_(Conversation.user_a_id == user.id, Conversation.user_b_id == other.id),
            and_(Conversation.user_a_id == other.id, Conversation.user_b_id == user.id),
        )
    ).first()

    if not c:
        c = Conversation(user_a_id=min(user.id, other.id), user_b_id=max(user.id, other.id))
        db.add(c)
        db.commit()
        db.refresh(c)

    return {"conversation_id": c.id, "with": other.username}


@router.get("/conversations")
def list_conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Conversation).filter(or_(Conversation.user_a_id == user.id, Conversation.user_b_id == user.id)).order_by(Conversation.created_at.desc()).all()
    out = []
    for c in rows:
        other_id = c.user_b_id if c.user_a_id == user.id else c.user_a_id
        other = db.query(User).filter(User.id == other_id).first()
        last = db.query(Message).filter(Message.conversation_id == c.id).order_by(Message.created_at.desc()).first()
        read = db.query(MessageRead).filter(MessageRead.conversation_id == c.id, MessageRead.user_id == user.id).first()
        last_read = read.last_read_message_id if read else 0
        unread = db.query(Message).filter(Message.conversation_id == c.id, Message.id > last_read, Message.sender_id != user.id, Message.is_deleted == False).count()

        out.append({
            "conversation_id": c.id,
            "with": {"id": other.id, "username": other.username, "display_name": other.display_name} if other else None,
            "last_message": last.body if last else None,
            "last_at": last.created_at.isoformat() if last else c.created_at.isoformat(),
            "unread_count": unread,
        })
    return out


@router.get("/conversations/{conversation_id}/messages")
def get_messages(conversation_id: int, limit: int = 50, offset: int = 0, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not c or (user.id not in [c.user_a_id, c.user_b_id]):
        raise HTTPException(status_code=404, detail="Conversation not found")

    rows = db.query(Message).filter(Message.conversation_id == conversation_id, Message.is_deleted == False).order_by(Message.created_at.asc()).offset(offset).limit(limit).all()
    return [{"id": m.id, "sender_id": m.sender_id, "body": m.body, "created_at": m.created_at.isoformat()} for m in rows]


@router.post("/conversations/{conversation_id}/messages")
def send_message(conversation_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    body = (payload.get("body") or "").strip()
    if not body:
        raise HTTPException(status_code=422, detail="Message body required")

    c = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not c or (user.id not in [c.user_a_id, c.user_b_id]):
        raise HTTPException(status_code=404, detail="Conversation not found")

    m = Message(conversation_id=conversation_id, sender_id=user.id, body=body)
    db.add(m)
    db.commit()
    db.refresh(m)
    read = db.query(MessageRead).filter(MessageRead.conversation_id == conversation_id, MessageRead.user_id == user.id).first()
    if not read:
        db.add(MessageRead(conversation_id=conversation_id, user_id=user.id, last_read_message_id=m.id))
    else:
        read.last_read_message_id = m.id
    db.commit()
    return {"id": m.id, "body": m.body, "sender_id": m.sender_id, "created_at": m.created_at.isoformat()}


@router.post("/conversations/{conversation_id}/read")
def mark_read(conversation_id: int, payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not c or (user.id not in [c.user_a_id, c.user_b_id]):
        raise HTTPException(status_code=404, detail="Conversation not found")

    message_id = int(payload.get("last_read_message_id") or 0)
    row = db.query(MessageRead).filter(MessageRead.conversation_id == conversation_id, MessageRead.user_id == user.id).first()
    if not row:
        row = MessageRead(conversation_id=conversation_id, user_id=user.id, last_read_message_id=message_id)
        db.add(row)
    else:
        row.last_read_message_id = message_id
    db.commit()
    return {"status": "ok"}


@router.post("/messages/{message_id}/delete")
def soft_delete_message(message_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.query(Message).filter(Message.id == message_id).first()
    if not m or m.sender_id != user.id:
        raise HTTPException(status_code=404, detail="Message not found")
    m.is_deleted = True
    db.commit()
    return {"status": "deleted"}


@router.post("/messages/{message_id}/report")
def report_message(message_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.query(Message).filter(Message.id == message_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Message not found")
    m.reported = True
    db.commit()
    return {"status": "reported"}
