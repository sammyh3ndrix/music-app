from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from app.database import get_db
from app.models import Upload, User, ListenHistory
from app.auth import get_current_user
from typing import Optional

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])

US_STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California",
    "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa",
    "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland",
    "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri",
    "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey",
    "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio",
    "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina",
    "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont",
    "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
    "DC": "District of Columbia",
}

REGIONS = {
    "Northeast": ["CT", "DE", "MA", "MD", "ME", "NH", "NJ", "NY", "PA", "RI", "VT", "DC"],
    "Southeast": ["AL", "AR", "FL", "GA", "KY", "LA", "MS", "NC", "SC", "TN", "VA", "WV"],
    "Midwest": ["IA", "IL", "IN", "KS", "MI", "MN", "MO", "ND", "NE", "OH", "SD", "WI"],
    "Southwest": ["AZ", "NM", "OK", "TX"],
    "West": ["AK", "CA", "CO", "HI", "ID", "MT", "NV", "OR", "UT", "WA", "WY"],
}

GENRES = [
    "Hip Hop", "Rap", "Trap", "Drill", "R&B", "Pop", "Country", "Rock", "Latin",
    "Afrobeats", "Reggae", "EDM", "Jazz", "Blues", "Soul", "Gospel", "Metal", "Punk",
    "Indie", "Alternative", "Lo-Fi", "Phonk", "Rage Rap", "Melodic Rap",
]


@router.get("/filters")
def get_filters(user: User = Depends(get_current_user)):
    """Return available filter options."""
    return {
        "states": US_STATES,
        "regions": REGIONS,
        "genres": GENRES,
    }


@router.get("/top-artists")
def top_artists(
    state: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    country: Optional[str] = Query("US"),
    genre: Optional[str] = Query(None),
    timeframe: str = Query("all"),
    limit: int = Query(50, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Top artists by play count, filterable by geography, genre, and timeframe."""
    from datetime import datetime, timezone, timedelta

    query = db.query(
        Upload.artist,
        func.sum(Upload.play_count).label("total_plays"),
        func.count(Upload.id).label("track_count"),
        func.sum(Upload.like_count).label("total_likes"),
        func.min(User.username).label("username"),
    ).join(User, Upload.user_id == User.id).filter(
        Upload.status == "published",
        Upload.artist.isnot(None),
    )

    # Timeframe filter
    if timeframe == "7d":
        query = query.filter(Upload.created_at >= datetime.now(timezone.utc) - timedelta(days=7))
    elif timeframe == "30d":
        query = query.filter(Upload.created_at >= datetime.now(timezone.utc) - timedelta(days=30))

    # Geography filters
    if state:
        query = query.filter(User.state == state)
    elif region and region in REGIONS:
        query = query.filter(User.state.in_(REGIONS[region]))
    if country:
        query = query.filter(User.country == country)

    # Genre filter
    if genre:
        query = query.filter(Upload.genre.ilike(f"%{genre}%"))

    results = query.group_by(Upload.artist).order_by(desc("total_plays")).limit(limit).all()

    return {
        "artists": [
            {
                "rank": i + 1,
                "artist": r.artist,
                "total_plays": r.total_plays or 0,
                "track_count": r.track_count or 0,
                "total_likes": r.total_likes or 0,
                "username": r.username,
            }
            for i, r in enumerate(results)
        ],
        "filters": {"state": state, "region": region, "country": country, "genre": genre},
    }


@router.get("/top-tracks")
def top_tracks(
    state: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    country: Optional[str] = Query("US"),
    genre: Optional[str] = Query(None),
    timeframe: str = Query("all"),
    limit: int = Query(50, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Top uploaded tracks by play count, filterable by geography, genre, and timeframe."""
    from datetime import datetime, timezone, timedelta

    query = db.query(Upload, User.username, User.display_name).join(User, Upload.user_id == User.id).filter(
        Upload.status == "published",
    )

    # Timeframe filter
    if timeframe == "7d":
        query = query.filter(Upload.created_at >= datetime.now(timezone.utc) - timedelta(days=7))
    elif timeframe == "30d":
        query = query.filter(Upload.created_at >= datetime.now(timezone.utc) - timedelta(days=30))

    if state:
        query = query.filter(User.state == state)
    elif region and region in REGIONS:
        query = query.filter(User.state.in_(REGIONS[region]))
    if country:
        query = query.filter(User.country == country)
    if genre:
        query = query.filter(Upload.genre.ilike(f"%{genre}%"))

    results = query.order_by(desc(Upload.play_count)).limit(limit).all()

    return {
        "tracks": [
            {
                "rank": i + 1,
                "id": t.id,
                "title": t.title,
                "artist": t.artist,
                "genre": t.genre,
                "artwork_url": t.artwork_url,
                "play_count": t.play_count or 0,
                "like_count": t.like_count or 0,
                "duration_sec": t.duration_sec,
                "filename": t.filename,
                "username": username,
                "display_name": display_name,
            }
            for i, (t, username, display_name) in enumerate(results)
        ],
        "filters": {"state": state, "region": region, "country": country, "genre": genre},
    }


@router.get("/discover")
def discover_uploads(
    genre: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    timeframe: str = Query("all"),  # 7d, 30d, all
    sort: str = Query("recent"),  # recent, popular, trending
    limit: int = Query(30, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Discover music uploaded to the platform."""
    from datetime import datetime, timezone, timedelta

    query = db.query(Upload, User.username, User.display_name).join(User, Upload.user_id == User.id).filter(Upload.status == "published")

    # Timeframe filter
    if timeframe == "7d":
        cutoff = datetime.now(timezone.utc) - timedelta(days=7)
        query = query.filter(Upload.created_at >= cutoff)
    elif timeframe == "30d":
        cutoff = datetime.now(timezone.utc) - timedelta(days=30)
        query = query.filter(Upload.created_at >= cutoff)

    # Region filter
    if region and region in REGIONS:
        query = query.filter(User.state.in_(REGIONS[region]))
    elif region and region not in ("", "Global"):
        query = query.filter(User.country == region)

    # Genre filter
    if genre:
        query = query.filter(Upload.genre.ilike(f"%{genre}%"))

    if sort == "popular":
        query = query.order_by(desc(Upload.play_count))
    elif sort == "trending":
        # Trending = most plays + recent
        query = query.order_by(desc(Upload.play_count), desc(Upload.created_at))
    else:
        query = query.order_by(desc(Upload.created_at))

    results = query.limit(limit).all()

    return {
        "tracks": [
            {
                "id": t.id,
                "title": t.title,
                "artist": t.artist,
                "genre": t.genre,
                "artwork_url": t.artwork_url,
                "play_count": t.play_count or 0,
                "like_count": t.like_count or 0,
                "duration_sec": t.duration_sec,
                "filename": t.filename,
                "username": username,
                "display_name": display_name,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t, username, display_name in results
        ],
    }
