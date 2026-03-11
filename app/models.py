from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, JSON, Text, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    auth_provider = Column(String, default="email")  # email, google, apple, phone
    phone_number = Column(String, unique=True, nullable=True)
    avatar_url = Column(String, nullable=True)
    onboarding_complete = Column(Boolean, default=False)
    onboarding_goals = Column(JSON, nullable=True)
    onboarding_genres = Column(JSON, nullable=True)
    spotify_linked = Column(Boolean, default=False)
    spotify_access_token = Column(String, nullable=True)
    spotify_refresh_token = Column(String, nullable=True)
    spotify_expires_at = Column(DateTime, nullable=True)
    youtube_access_token = Column(String, nullable=True)
    youtube_refresh_token = Column(String, nullable=True)
    youtube_expires_at = Column(DateTime, nullable=True)
    city = Column(String, nullable=True)
    state = Column(String, nullable=True)
    country = Column(String, default="US")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Profile fields
    display_name = Column(String, nullable=True)
    bio = Column(Text, nullable=True)
    profile_picture = Column(String, nullable=True)  # URL to uploaded profile pic
    is_public = Column(Boolean, default=True)  # True=public (discoverable), False=private
    is_artist = Column(Boolean, default=False)  # Artist accounts get extra features
    artist_verified = Column(Boolean, default=False)
    website_url = Column(String, nullable=True)
    instagram_handle = Column(String, nullable=True)
    twitter_handle = Column(String, nullable=True)

    # Personalization engine fields
    listening_identity = Column(JSON, nullable=True)  # genres, energy, mood, bpm, explicit toggle
    discovery_preferences = Column(JSON, nullable=True)  # mainstream/underground, tolerance, region, popularity bias
    privacy_settings = Column(JSON, nullable=True)  # listening/stats/followers visibility
    connected_apps = Column(JSON, nullable=True)  # spotify/apple/soundcloud connection flags/meta
    artist_mode_settings = Column(JSON, nullable=True)  # upload visibility, growth settings, studio prefs
    interface_settings = Column(JSON, nullable=True)  # density, spacing, font scale, zoom, theme, accent, perf mode
    birth_year = Column(Integer, nullable=True)

    uploads = relationship("Upload", back_populates="user")
    likes = relationship("Like", back_populates="user")
    history = relationship("ListenHistory", back_populates="user")
    catalogs = relationship("Catalog", back_populates="user")
    followers = relationship("Follow", foreign_keys="Follow.following_id", back_populates="following")
    following = relationship("Follow", foreign_keys="Follow.follower_id", back_populates="follower")


class Follow(Base):
    __tablename__ = "follows"

    id = Column(Integer, primary_key=True, index=True)
    follower_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    following_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    follower = relationship("User", foreign_keys=[follower_id], back_populates="following")
    following = relationship("User", foreign_keys=[following_id], back_populates="followers")


class Stream(Base):
    """Tracks when a song is streamed 66%+ of its duration."""
    __tablename__ = "streams"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=False)
    duration_listened = Column(Float, nullable=True)  # seconds listened
    counted = Column(Boolean, default=True)  # True if >=66% threshold met
    streamed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class GenreProfile(Base):
    __tablename__ = "genre_profiles"

    id = Column(Integer, primary_key=True, index=True)
    genre = Column(String, unique=True, index=True, nullable=False)
    origin = Column(String, nullable=True)
    era = Column(String, nullable=True)
    history = Column(Text, nullable=True)
    characteristics = Column(Text, nullable=True)
    bpm_range = Column(String, nullable=True)
    pioneers = Column(JSON, nullable=True)
    roots = Column(JSON, nullable=True)
    associated_artists = Column(JSON, nullable=True)
    source = Column(String, default="dynamic")
    confidence = Column(Integer, default=70)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class Catalog(Base):
    __tablename__ = "catalogs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)  # "Rap", "Country", "Chill Vibes"
    description = Column(String, nullable=True)
    icon = Column(String, nullable=True)  # emoji or icon name
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="catalogs")
    playlists = relationship("Playlist", back_populates="catalog")


class Playlist(Base):
    __tablename__ = "playlists"

    id = Column(Integer, primary_key=True, index=True)
    catalog_id = Column(Integer, ForeignKey("catalogs.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    cover_image = Column(String, nullable=True)
    is_public = Column(Boolean, default=False)
    visibility = Column(String, default="private")  # private|unlisted|public
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    like_count = Column(Integer, default=0)

    catalog = relationship("Catalog", back_populates="playlists")
    items = relationship("PlaylistItem", back_populates="playlist")
    likes = relationship("Like", back_populates="playlist")


class PlaylistItem(Base):
    __tablename__ = "playlist_items"

    id = Column(Integer, primary_key=True, index=True)
    playlist_id = Column(Integer, ForeignKey("playlists.id"), nullable=False)
    track_id = Column(Integer, ForeignKey("tracks.id"), nullable=True)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=True)
    title = Column(String, nullable=True)
    artist = Column(String, nullable=True)
    provider = Column(String, nullable=True)
    provider_id = Column(String, nullable=True, index=True)
    duration_ms = Column(Integer, nullable=True)
    artwork_url = Column(String, nullable=True)
    genre = Column(String, nullable=True)
    mood = Column(String, nullable=True)
    popularity = Column(Integer, nullable=True)
    position = Column(Integer, default=0)
    added_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    playlist = relationship("Playlist", back_populates="items")


class Track(Base):
    __tablename__ = "tracks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    artist = Column(String, nullable=False)
    album = Column(String)
    duration_ms = Column(Integer)
    artwork_url = Column(String)
    preview_url = Column(String, nullable=True)
    provider = Column(String)  # spotify, apple, soundcloud
    provider_id = Column(String, index=True)
    popularity = Column(Integer, nullable=True)  # 0-100
    genres = Column(JSON, nullable=True)
    features = Column(JSON)  # BPM, key, energy, etc.
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    likes = relationship("Like", back_populates="track")
    history = relationship("ListenHistory", back_populates="track")


class Upload(Base):
    __tablename__ = "uploads"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename = Column(String, nullable=False)
    original_name = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_size = Column(Integer)
    mime_type = Column(String)
    title = Column(String)
    artist = Column(String)
    duration_sec = Column(Float)
    features = Column(JSON)
    genre = Column(String, nullable=True)
    artwork_url = Column(String, nullable=True)
    play_count = Column(Integer, default=0)
    like_count = Column(Integer, default=0)
    release_date = Column(String, nullable=True)
    mood = Column(String, nullable=True)
    has_808 = Column(Boolean, nullable=True)
    sentiment = Column(String, nullable=True)
    engagement_score = Column(Float, default=0.0)
    explicit = Column(Boolean, default=False)
    release_id = Column(Integer, ForeignKey("releases.id"), nullable=True)
    status = Column(String, default="pending")
    error_message = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="uploads")
    credits = relationship("Credit", back_populates="upload")
    release = relationship("Release", back_populates="uploads")


class Like(Base):
    __tablename__ = "likes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    track_id = Column(Integer, ForeignKey("tracks.id"), nullable=True)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=True)
    playlist_id = Column(Integer, ForeignKey("playlists.id"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="likes")
    track = relationship("Track", back_populates="likes")
    playlist = relationship("Playlist", back_populates="likes")


class ListenHistory(Base):
    __tablename__ = "listen_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    track_id = Column(Integer, ForeignKey("tracks.id"), nullable=True)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=True)
    listened_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    city = Column(String, nullable=True)
    country = Column(String, nullable=True)

    user = relationship("User", back_populates="history")
    track = relationship("Track", back_populates="history")

class PlaylistShare(Base):
    __tablename__ = "playlist_shares"

    id = Column(Integer, primary_key=True, index=True)
    playlist_id = Column(Integer, ForeignKey("playlists.id"), nullable=False, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    share_token = Column(String, unique=True, index=True, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_a_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    user_b_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class DemoLead(Base):
    __tablename__ = "demo_leads"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    phone_number = Column(String, nullable=True)
    consent_updates = Column(Boolean, default=True)
    consent_marketing = Column(Boolean, default=False)
    consent_version = Column(String, default="v1")
    source = Column(String, default="demo_gate")
    status = Column(String, default="active")  # active|unsubscribed|bounced
    unsubscribe_token = Column(String, unique=True, index=True, nullable=False)
    utm_source = Column(String, nullable=True)
    utm_campaign = Column(String, nullable=True)
    first_seen_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_seen_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    body = Column(Text, nullable=False)
    is_deleted = Column(Boolean, default=False)
    reported = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Album(Base):
    __tablename__ = "albums"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    artwork_url = Column(String, nullable=True)
    tracks = Column(JSON, nullable=True)  # [{title, artwork_url, duration_sec, genre}]
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Release(Base):
    __tablename__ = "releases"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    release_type = Column(String, nullable=False)  # single, ep, album
    description = Column(Text, nullable=True)
    genre = Column(String, nullable=True)
    release_date = Column(String, nullable=True)
    artwork_url = Column(String, nullable=True)
    status = Column(String, default="draft")  # draft, published
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    uploads = relationship("Upload", back_populates="release")
    release_tracks = relationship("ReleaseTrack", back_populates="release", cascade="all, delete-orphan")


class ReleaseTrack(Base):
    __tablename__ = "release_tracks"

    id = Column(Integer, primary_key=True, index=True)
    release_id = Column(Integer, ForeignKey("releases.id"), nullable=False, index=True)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=False)
    track_number = Column(Integer, default=1)
    disc_number = Column(Integer, default=1)

    release = relationship("Release", back_populates="release_tracks")
    upload = relationship("Upload")


class Credit(Base):
    __tablename__ = "credits"

    id = Column(Integer, primary_key=True, index=True)
    upload_id = Column(Integer, ForeignKey("uploads.id"), nullable=False, index=True)
    role = Column(String, nullable=False)  # producer, songwriter, lyricist, composer, featured_artist, mixing_engineer, mastering_engineer, audio_engineer, arranger, vocals, instrumentalist
    person_name = Column(String, nullable=False)
    credited_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    upload = relationship("Upload", back_populates="credits")


class PlaylistCollaborator(Base):
    __tablename__ = "playlist_collaborators"

    id = Column(Integer, primary_key=True, index=True)
    playlist_id = Column(Integer, ForeignKey("playlists.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    role = Column(String, default="viewer")  # owner|collaborator|viewer
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class MessageRead(Base):
    __tablename__ = "message_reads"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    last_read_message_id = Column(Integer, nullable=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class CollabInvite(Base):
    __tablename__ = "collab_invites"

    id = Column(Integer, primary_key=True, index=True)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    to_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    message = Column(String, nullable=True)
    status = Column(String, default="pending")  # pending/accepted/declined
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, nullable=True)


class BreakoutSnapshot(Base):
    __tablename__ = "breakout_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    spotify_id = Column(String, index=True, nullable=False)
    name = Column(String, nullable=False)
    image = Column(String, nullable=True)
    genres = Column(JSON, default=list)
    followers = Column(Integer, default=0)
    popularity = Column(Integer, default=0)
    monthly_listeners_proxy = Column(Integer, default=0)  # popularity * followers heuristic
    youtube_channel_id = Column(String, nullable=True)
    youtube_recent_views = Column(Integer, default=0)     # total views on uploads last 30d
    youtube_sub_count = Column(Integer, default=0)
    momentum_score = Column(Float, default=0.0)           # computed composite score
    follower_delta_7d = Column(Integer, default=0)        # change vs 7 days ago
    popularity_delta_7d = Column(Integer, default=0)
    snapshot_date = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    spotify_url = Column(String, nullable=True)
