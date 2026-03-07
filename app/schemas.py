from pydantic import BaseModel
from typing import Optional
from datetime import datetime


# --- Auth ---
class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str
    display_name: Optional[str] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str = ""
    token_type: str = "bearer"
    user_id: int
    username: str


# --- Onboarding ---
class OnboardingGoals(BaseModel):
    goals: list[str]  # ["search_new_music", "compare_tracks", "understand_taste"]


class OnboardingGenres(BaseModel):
    genres: dict  # {"hip_hop": ["trap", "boom_bap"], "rock": ["alt_rock"]}


# --- Users ---
class UserResponse(BaseModel):
    id: int
    email: str
    username: str
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None
    onboarding_complete: bool = False
    spotify_linked: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


# --- Catalogs ---
class CatalogCreate(BaseModel):
    name: str
    description: Optional[str] = None
    icon: Optional[str] = None


class CatalogResponse(BaseModel):
    id: int
    user_id: int
    name: str
    description: Optional[str] = None
    icon: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- Playlists ---
class PlaylistCreate(BaseModel):
    name: str
    description: Optional[str] = None
    cover_image: Optional[str] = None
    is_public: bool = False


class PlaylistResponse(BaseModel):
    id: int
    catalog_id: int
    name: str
    description: Optional[str] = None
    cover_image: Optional[str] = None
    is_public: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class PlaylistItemAdd(BaseModel):
    track_id: Optional[int] = None
    upload_id: Optional[int] = None
    position: Optional[int] = 0


# --- Tracks ---
class TrackResponse(BaseModel):
    id: int
    title: str
    artist: str
    album: Optional[str] = None
    duration_ms: Optional[int] = None
    artwork_url: Optional[str] = None
    preview_url: Optional[str] = None
    provider: Optional[str] = None
    provider_id: Optional[str] = None
    popularity: Optional[int] = None
    genres: Optional[list] = None
    features: Optional[dict] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- Uploads ---
class UploadResponse(BaseModel):
    id: int
    user_id: int
    original_name: str
    file_size: Optional[int] = None
    title: Optional[str] = None
    artist: Optional[str] = None
    genre: Optional[str] = None
    release_date: Optional[str] = None
    duration_sec: Optional[float] = None
    features: Optional[dict] = None
    mood: Optional[str] = None
    has_808: Optional[bool] = None
    sentiment: Optional[str] = None
    play_count: Optional[int] = 0
    like_count: Optional[int] = 0
    engagement_score: Optional[float] = 0.0
    artwork_url: Optional[str] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


# --- Analysis ---
class AnalysisResponse(BaseModel):
    upload_id: int
    status: str
    features: Optional[dict] = None
