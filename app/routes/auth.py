from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database import get_db, SessionLocal
from app.models import User
from app.auth import hash_password, verify_password, create_access_token, create_refresh_token, verify_refresh_token, get_current_user
from app.schemas import RegisterRequest, LoginRequest, TokenResponse
from pydantic import BaseModel
import os
import threading
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)

router = APIRouter(prefix="/auth", tags=["auth"])

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")

# US state → region mapping for leaderboard region filter
US_STATE_REGIONS = {
    "CT": "Northeast", "ME": "Northeast", "MA": "Northeast", "NH": "Northeast",
    "RI": "Northeast", "VT": "Northeast", "NJ": "Northeast", "NY": "Northeast",
    "PA": "Northeast", "DE": "Northeast", "MD": "Northeast", "DC": "Northeast",
    "AL": "Southeast", "AR": "Southeast", "FL": "Southeast", "GA": "Southeast",
    "KY": "Southeast", "LA": "Southeast", "MS": "Southeast", "NC": "Southeast",
    "SC": "Southeast", "TN": "Southeast", "VA": "Southeast", "WV": "Southeast",
    "IL": "Midwest", "IN": "Midwest", "IA": "Midwest", "KS": "Midwest",
    "MI": "Midwest", "MN": "Midwest", "MO": "Midwest", "NE": "Midwest",
    "ND": "Midwest", "OH": "Midwest", "SD": "Midwest", "WI": "Midwest",
    "AZ": "Southwest", "NM": "Southwest", "OK": "Southwest", "TX": "Southwest",
    "AK": "West", "CA": "West", "CO": "West", "HI": "West", "ID": "West",
    "MT": "West", "NV": "West", "OR": "West", "UT": "West", "WA": "West", "WY": "West",
}


def _geolocate_user(user_id: int, ip: str):
    """Background task: look up IP location and update user's city/state/country."""
    import httpx
    try:
        # ip-api.com is free for non-commercial use, no key needed
        resp = httpx.get(f"http://ip-api.com/json/{ip}?fields=status,country,countryCode,regionName,region,city", timeout=5)
        if resp.status_code != 200:
            return
        data = resp.json()
        if data.get("status") != "success":
            return
        db = SessionLocal()
        try:
            user = db.query(User).filter(User.id == user_id).first()
            if not user:
                return
            # Only set if not already set (don't overwrite manual edits)
            if not user.city:
                user.city = data.get("city")
            if not user.state:
                user.state = data.get("region")  # 2-letter state code for US
            if not user.country:
                user.country = data.get("countryCode")  # "US", "GB", etc.
            db.commit()
        finally:
            db.close()
    except Exception as e:
        print(f"[AUTH] Geolocation failed for user {user_id}: {e}")


def _get_client_ip(request: Request) -> str:
    """Extract real client IP, respecting X-Forwarded-For behind proxies."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else ""


@router.post("/register", response_model=TokenResponse)
@limiter.limit("5/minute")
def register(req: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    existing = db.query(User).filter(
        (User.email == req.email) | (User.username == req.username)
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email or username already taken")

    user = User(
        email=req.email,
        username=req.username,
        hashed_password=hash_password(req.password),
        auth_provider="email",
        display_name=req.display_name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Auto-detect location from IP in background (doesn't slow down registration)
    client_ip = _get_client_ip(request)
    if client_ip and client_ip not in ("127.0.0.1", "::1", "localhost"):
        threading.Thread(target=_geolocate_user, args=(user.id, client_ip), daemon=True).start()

    access = create_access_token({"sub": user.id})
    refresh = create_refresh_token({"sub": user.id})
    return TokenResponse(access_token=access, refresh_token=refresh, user_id=user.id, username=user.username)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == req.email).first()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    access = create_access_token({"sub": user.id})
    refresh = create_refresh_token({"sub": user.id})
    return TokenResponse(access_token=access, refresh_token=refresh, user_id=user.id, username=user.username)


class GoogleAuthRequest(BaseModel):
    credential: str  # Google access token


@router.post("/google", response_model=TokenResponse)
@limiter.limit("10/minute")
def google_auth(req: GoogleAuthRequest, request: Request, db: Session = Depends(get_db)):
    """Authenticate or register a user via Google access token."""
    import httpx

    # Verify the access token by fetching user info from Google
    try:
        resp = httpx.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {req.credential}"},
            timeout=10,
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid Google token")
        idinfo = resp.json()
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Could not verify Google token")

    email = idinfo.get("email")
    if not email:
        raise HTTPException(status_code=400, detail="Google account has no email")

    # Check if user exists
    user = db.query(User).filter(User.email == email).first()

    if not user:
        # Auto-register
        name = idinfo.get("name", "")
        picture = idinfo.get("picture", "")
        # Generate a username from email prefix
        base_username = email.split("@")[0].lower().replace(".", "").replace("+", "")[:20]
        username = base_username
        suffix = 1
        while db.query(User).filter(User.username == username).first():
            username = f"{base_username}{suffix}"
            suffix += 1

        user = User(
            email=email,
            username=username,
            hashed_password="",
            auth_provider="google",
            display_name=name or None,
            avatar_url=picture or None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        # Auto-detect location for new Google users
        client_ip = _get_client_ip(request)
        if client_ip and client_ip not in ("127.0.0.1", "::1", "localhost"):
            threading.Thread(target=_geolocate_user, args=(user.id, client_ip), daemon=True).start()

    access = create_access_token({"sub": user.id})
    refresh = create_refresh_token({"sub": user.id})
    return TokenResponse(access_token=access, refresh_token=refresh, user_id=user.id, username=user.username)


class RefreshRequest(BaseModel):
    refresh_token: str


@router.post("/refresh", response_model=TokenResponse)
def refresh_token_endpoint(body: RefreshRequest, db: Session = Depends(get_db)):
    """Issue a fresh access + refresh token using a valid refresh token."""
    user_id = verify_refresh_token(body.refresh_token)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    access = create_access_token({"sub": user.id})
    refresh = create_refresh_token({"sub": user.id})
    return TokenResponse(access_token=access, refresh_token=refresh, user_id=user.id, username=user.username)
