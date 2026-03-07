"""Notification system — create, list, mark-read, delete notifications."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
import sqlite3
import os
import time

from app.database import get_db
from app.auth import get_current_user
from app.models import User

router = APIRouter(prefix="/notifications", tags=["notifications"])

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_table():
    conn = _get_conn()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL DEFAULT 'info',
            title TEXT NOT NULL,
            message TEXT NOT NULL DEFAULT '',
            link TEXT,
            read INTEGER NOT NULL DEFAULT 0,
            created_at REAL NOT NULL
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications(user_id, read)")
    conn.commit()
    conn.close()


_ensure_table()


class NotificationCreate(BaseModel):
    type: str = "info"  # info, success, warning, recommendation, social
    title: str
    message: str = ""
    link: Optional[str] = None


class NotificationOut(BaseModel):
    id: int
    type: str
    title: str
    message: str
    link: Optional[str]
    read: bool
    created_at: float


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    limit: int = 50,
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    if unread_only:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? AND read = 0 ORDER BY created_at DESC LIMIT ?",
            (current_user.id, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
            (current_user.id, limit),
        ).fetchall()
    conn.close()
    return [
        NotificationOut(
            id=r["id"], type=r["type"], title=r["title"], message=r["message"],
            link=r["link"], read=bool(r["read"]), created_at=r["created_at"],
        )
        for r in rows
    ]


@router.get("/unread-count")
def unread_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    count = conn.execute(
        "SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read = 0",
        (current_user.id,),
    ).fetchone()[0]
    conn.close()
    return {"count": count}


@router.post("", response_model=NotificationOut)
def create_notification(
    body: NotificationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = time.time()
    conn = _get_conn()
    cur = conn.execute(
        "INSERT INTO notifications (user_id, type, title, message, link, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
        (current_user.id, body.type, body.title, body.message, body.link, now),
    )
    nid = cur.lastrowid
    conn.commit()
    conn.close()
    return NotificationOut(
        id=nid, type=body.type, title=body.title, message=body.message,
        link=body.link, read=False, created_at=now,
    )


@router.patch("/{notification_id}/read")
def mark_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    conn.execute(
        "UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?",
        (notification_id, current_user.id),
    )
    conn.commit()
    conn.close()
    return {"ok": True}


@router.patch("/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    conn.execute(
        "UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0",
        (current_user.id,),
    )
    conn.commit()
    conn.close()
    return {"ok": True}


@router.delete("/{notification_id}")
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_conn()
    conn.execute(
        "DELETE FROM notifications WHERE id = ? AND user_id = ?",
        (notification_id, current_user.id),
    )
    conn.commit()
    conn.close()
    return {"ok": True}
