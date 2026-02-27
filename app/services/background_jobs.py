from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.models import User
from app.services.token_lifecycle import refresh_spotify
import os


def refresh_provider_tokens_job():
    db: Session = SessionLocal()
    try:
        users = db.query(User).filter(User.spotify_linked == True).all()
        for u in users:
            exp = u.spotify_expires_at
            if not exp:
                continue
            # refresh if expires in next 10 min
            if (exp.replace(tzinfo=timezone.utc) - datetime.now(timezone.utc)).total_seconds() < 600:
                refresh_spotify(u, os.getenv("SPOTIFY_CLIENT_ID", ""), os.getenv("SPOTIFY_CLIENT_SECRET", ""))
        db.commit()
    finally:
        db.close()
