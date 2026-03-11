import warnings
warnings.filterwarnings("ignore", message=".*HMAC key.*")

from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import bcrypt
import jwt
import os

from app.database import get_db
from app.models import User

SECRET_KEY = os.getenv("SECRET_KEY", "music-platform-super-secret-key-change-me-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours
REFRESH_TOKEN_EXPIRE_DAYS = 30

bearer_scheme = HTTPBearer()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    to_encode["sub"] = str(to_encode["sub"])
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    to_encode["sub"] = str(to_encode["sub"])
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def verify_refresh_token(token: str) -> Optional[int]:
    """Verify a refresh token and return the user_id, or None if invalid."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], options={"verify_exp": True})
        if payload.get("type") != "refresh":
            return None
        user_id_raw = payload.get("sub")
        if user_id_raw is None:
            return None
        return int(user_id_raw)
    except (jwt.ExpiredSignatureError, jwt.DecodeError, jwt.InvalidTokenError, ValueError):
        return None


DEMO_TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJkZW1vIjp0cnVlfQ.demo_signature"


def _get_or_create_demo_user(db: Session) -> User:
    """Return a demo user with a valid Spotify client-credentials token for search/browse."""
    demo = db.query(User).filter(User.username == "demo_user").first()
    if not demo:
        demo = User(
            username="demo_user",
            email="demo@musicplatform.app",
            display_name="Music Explorer",
            hashed_password=hash_password("demo_not_a_real_password"),
            spotify_linked=True,
        )
        db.add(demo)
        db.commit()
        db.refresh(demo)

    # Ensure demo user has a valid Spotify access token via client credentials
    import httpx
    needs_token = not demo.spotify_access_token
    if demo.spotify_access_token:
        # Quick check if token still works
        try:
            r = httpx.get("https://api.spotify.com/v1/browse/categories?limit=1",
                          headers={"Authorization": f"Bearer {demo.spotify_access_token}"}, timeout=4)
            if r.status_code == 401:
                needs_token = True
        except Exception:
            needs_token = True

    if needs_token:
        client_id = os.getenv("SPOTIFY_CLIENT_ID", "")
        client_secret = os.getenv("SPOTIFY_CLIENT_SECRET", "")
        if client_id and client_secret:
            try:
                import base64
                creds = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
                r = httpx.post("https://accounts.spotify.com/api/token",
                               data={"grant_type": "client_credentials"},
                               headers={"Authorization": f"Basic {creds}", "Content-Type": "application/x-www-form-urlencoded"},
                               timeout=10)
                if r.status_code == 200:
                    demo.spotify_access_token = r.json().get("access_token")
                    demo.spotify_linked = True
                    db.commit()
            except Exception as e:
                print(f"[DEMO] Client credentials token fetch failed: {e}")

    return demo


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme), db: Session = Depends(get_db)) -> User:
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )

    # Quick sanity check before trying to decode
    if not token or token.count(".") != 2:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Demo mode: return a demo user with client-credentials Spotify access
    if token == DEMO_TOKEN:
        return _get_or_create_demo_user(db)

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], options={"verify_exp": True})
        user_id_raw = payload.get("sub")
        if user_id_raw is None:
            raise credentials_exception
        user_id = int(user_id_raw)
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except (jwt.DecodeError, jwt.InvalidTokenError, ValueError) as e:
        print(f"[AUTH] Token decode failed: {e}")
        raise credentials_exception
    except Exception as e:
        print(f"[AUTH] Unexpected token error: {e}")
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
    return user


def get_current_user_with_spotify(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Same as get_current_user, but also auto-refreshes expired Spotify tokens."""
    user = get_current_user(credentials, db)
    if user.spotify_linked and user.spotify_access_token:
        import httpx
        try:
            test = httpx.get(
                "https://api.spotify.com/v1/me",
                headers={"Authorization": f"Bearer {user.spotify_access_token}"},
                timeout=5,
            )
            if test.status_code == 401 and user.spotify_refresh_token:
                from app.routes.spotify import refresh_spotify_token
                refreshed = refresh_spotify_token(user, db)
                if not refreshed:
                    print(f"[AUTH] Spotify refresh failed for user {user.id}")
        except Exception as e:
            print(f"[AUTH] Spotify check error: {e}")
    return user
