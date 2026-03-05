"""
Breakout Signals — real momentum detection using Spotify + YouTube data.
Stores snapshots every 6h, computes deltas for genuine breakout detection.
"""
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from app.database import get_db
from app.models import User, BreakoutSnapshot
from app.auth import get_current_user
from datetime import datetime, timedelta, timezone
import httpx
import os
import asyncio
import time

router = APIRouter(prefix="/signals", tags=["breakout signals"])

SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID", "")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET", "")
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")

# ── In-memory cache to avoid hammering APIs ──
_scan_cache: dict = {}
_SCAN_COOLDOWN = 3600 * 2  # 2 hours between full scans


async def _get_spotify_client_token() -> str | None:
    """Get a client credentials token (no user auth needed)."""
    if not SPOTIFY_CLIENT_ID:
        return None
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(
            "https://accounts.spotify.com/api/token",
            data={"grant_type": "client_credentials"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            auth=(SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET),
        )
        return resp.json().get("access_token")


async def _fetch_spotify_artists(token: str, ids: list[str]) -> list[dict]:
    """Fetch artist details from Spotify in batches of 50."""
    results = []
    async with httpx.AsyncClient(timeout=15) as client:
        for i in range(0, len(ids), 50):
            batch = ids[i:i + 50]
            resp = await client.get(
                f"https://api.spotify.com/v1/artists?ids={','.join(batch)}",
                headers={"Authorization": f"Bearer {token}"},
            )
            if resp.status_code == 200:
                results.extend(resp.json().get("artists", []))
    return results


async def _search_spotify_emerging(token: str, genres: list[str], limit: int = 20) -> list[dict]:
    """Search Spotify for emerging artists in hot genres."""
    artists = []
    seen = set()
    async with httpx.AsyncClient(timeout=15) as client:
        for genre in genres[:6]:
            resp = await client.get(
                "https://api.spotify.com/v1/search",
                params={"q": f"genre:{genre}", "type": "artist", "limit": 50, "market": "US"},
                headers={"Authorization": f"Bearer {token}"},
            )
            if resp.status_code != 200:
                continue
            for a in resp.json().get("artists", {}).get("items", []):
                if a["id"] not in seen:
                    seen.add(a["id"])
                    followers = a.get("followers", {}).get("total", 0)
                    # Focus on artists between 1K-200K followers (emerging, not unknown, not mainstream)
                    if 1000 <= followers <= 200000:
                        artists.append(a)
    # Sort by popularity descending — higher popularity with lower followers = breakout signal
    artists.sort(key=lambda a: a.get("popularity", 0), reverse=True)
    return artists[:limit * 3]  # return extra for filtering later


async def _get_youtube_stats(artist_name: str) -> dict:
    """Get YouTube channel stats for an artist."""
    if not YOUTUBE_API_KEY:
        return {}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            # Search for artist's channel
            search = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={"part": "snippet", "q": f"{artist_name} official", "type": "channel", "maxResults": 1, "key": YOUTUBE_API_KEY},
            )
            items = search.json().get("items", [])
            if not items:
                return {}
            channel_id = items[0]["id"].get("channelId", "")
            if not channel_id:
                return {}

            # Get channel stats
            ch_resp = await client.get(
                "https://www.googleapis.com/youtube/v3/channels",
                params={"part": "statistics", "id": channel_id, "key": YOUTUBE_API_KEY},
            )
            ch_items = ch_resp.json().get("items", [])
            if not ch_items:
                return {}
            stats = ch_items[0].get("statistics", {})

            # Get recent videos (last 30 days)
            videos_resp = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params={
                    "part": "snippet", "channelId": channel_id, "type": "video",
                    "order": "date", "maxResults": 5, "key": YOUTUBE_API_KEY,
                    "publishedAfter": (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                },
            )
            video_ids = [v["id"]["videoId"] for v in videos_resp.json().get("items", []) if v.get("id", {}).get("videoId")]
            recent_views = 0
            if video_ids:
                vids_resp = await client.get(
                    "https://www.googleapis.com/youtube/v3/videos",
                    params={"part": "statistics", "id": ",".join(video_ids), "key": YOUTUBE_API_KEY},
                )
                for v in vids_resp.json().get("items", []):
                    recent_views += int(v.get("statistics", {}).get("viewCount", 0))

            return {
                "channel_id": channel_id,
                "sub_count": int(stats.get("subscriberCount", 0)),
                "recent_views": recent_views,
            }
    except Exception as e:
        print(f"[BREAKOUT] YouTube lookup failed for {artist_name}: {e}")
        return {}


def _compute_momentum(artist: dict, prev_snapshot: BreakoutSnapshot | None, yt: dict) -> float:
    """
    Compute momentum score (0-100) from real signals:
    - Popularity-to-follower ratio (Spotify)
    - Follower growth (7d delta)
    - Popularity growth (7d delta)
    - YouTube recent upload views vs subscriber count
    """
    followers = artist.get("followers", {}).get("total", 0)
    popularity = artist.get("popularity", 0)
    score = 0.0

    # Signal 1: Pop-to-follower ratio (35%)
    # High popularity with low followers = organic viral growth
    if followers > 0:
        ratio = (popularity * 100) / (followers / 1000 + 1)
        ratio_score = min(35, ratio * 0.7)
        score += ratio_score

    # Signal 2: Follower delta (20%)
    if prev_snapshot and prev_snapshot.followers > 0:
        follower_growth = (followers - prev_snapshot.followers) / prev_snapshot.followers
        growth_score = min(20, follower_growth * 200)  # 10% growth = 20 points
        score += max(0, growth_score)

    # Signal 3: Popularity delta (20%)
    if prev_snapshot:
        pop_delta = popularity - prev_snapshot.popularity
        pop_score = min(20, pop_delta * 2)  # +10 popularity = 20 points
        score += max(0, pop_score)
    else:
        # First scan — give credit for existing popularity
        score += min(15, popularity * 0.2)

    # Signal 4: YouTube velocity (25%)
    # Recent views relative to subscriber count = viral content
    yt_subs = yt.get("sub_count", 0)
    yt_views = yt.get("recent_views", 0)
    if yt_subs > 0 and yt_views > 0:
        view_ratio = yt_views / (yt_subs + 1)
        yt_score = min(25, view_ratio * 5)  # 5x views:subs = 25 points
        score += yt_score
    elif yt_views > 10000:
        score += 10  # decent views even without sub data

    # Genre bonus: trending genres get a small bump
    trending_genres = {"rage rap", "melodic rap", "hyperpop", "afrobeats", "amapiano",
                       "pluggnb", "jersey club", "latin trap", "phonk", "uk drill", "detroit rap"}
    artist_genres = set(g.lower() for g in artist.get("genres", []))
    if artist_genres & trending_genres:
        score += 5

    return round(min(99, max(0, score)), 1)


@router.post("/scan")
async def run_breakout_scan(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Run a full breakout scan — fetches fresh data from Spotify + YouTube."""
    last_scan = _scan_cache.get("last_scan_ts", 0)
    if time.time() - last_scan < _SCAN_COOLDOWN:
        remaining = int((_SCAN_COOLDOWN - (time.time() - last_scan)) / 60)
        return {"status": "cooldown", "message": f"Last scan was recent. Next scan available in ~{remaining} min.", "cached": True}

    token = await _get_spotify_client_token()
    if not token:
        raise HTTPException(status_code=500, detail="Spotify credentials not configured")

    # Search for emerging artists across hot genres
    hot_genres = ["rage rap", "melodic rap", "hyperpop", "pluggnb", "underground hip hop",
                  "detroit rap", "uk drill", "afrobeats", "phonk", "jersey club"]

    print("[BREAKOUT] Starting scan...")
    emerging = await _search_spotify_emerging(token, hot_genres, limit=30)
    print(f"[BREAKOUT] Found {len(emerging)} emerging artists from Spotify")

    # Get YouTube data for top candidates (limit API calls)
    top_candidates = emerging[:20]
    yt_data = {}
    yt_tasks = [_get_youtube_stats(a["name"]) for a in top_candidates[:10]]  # top 10 only for YT
    yt_results = await asyncio.gather(*yt_tasks, return_exceptions=True)
    for i, result in enumerate(yt_results):
        if isinstance(result, dict):
            yt_data[top_candidates[i]["id"]] = result

    # Compute scores and store snapshots
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)
    results = []

    for artist in top_candidates:
        sid = artist["id"]
        yt = yt_data.get(sid, {})

        # Find previous snapshot for delta computation
        prev = db.query(BreakoutSnapshot).filter(
            BreakoutSnapshot.spotify_id == sid,
            BreakoutSnapshot.snapshot_date >= week_ago,
        ).order_by(desc(BreakoutSnapshot.snapshot_date)).first()

        momentum = _compute_momentum(artist, prev, yt)
        followers = artist.get("followers", {}).get("total", 0)
        popularity = artist.get("popularity", 0)

        snapshot = BreakoutSnapshot(
            spotify_id=sid,
            name=artist["name"],
            image=artist.get("images", [{}])[0].get("url"),
            genres=artist.get("genres", []),
            followers=followers,
            popularity=popularity,
            monthly_listeners_proxy=int(popularity * (followers / 100 + 1)),
            youtube_channel_id=yt.get("channel_id"),
            youtube_recent_views=yt.get("recent_views", 0),
            youtube_sub_count=yt.get("sub_count", 0),
            momentum_score=momentum,
            follower_delta_7d=followers - prev.followers if prev else 0,
            popularity_delta_7d=popularity - prev.popularity if prev else 0,
            snapshot_date=now,
            spotify_url=artist.get("external_urls", {}).get("spotify"),
        )
        db.add(snapshot)
        results.append({
            "name": artist["name"],
            "spotify_id": sid,
            "image": artist.get("images", [{}])[0].get("url"),
            "genres": artist.get("genres", []),
            "followers": followers,
            "popularity": popularity,
            "momentum_score": momentum,
            "follower_delta_7d": snapshot.follower_delta_7d,
            "popularity_delta_7d": snapshot.popularity_delta_7d,
            "youtube_recent_views": yt.get("recent_views", 0),
            "youtube_subs": yt.get("sub_count", 0),
            "spotify_url": artist.get("external_urls", {}).get("spotify"),
        })

    db.commit()
    _scan_cache["last_scan_ts"] = time.time()
    results.sort(key=lambda x: x["momentum_score"], reverse=True)

    print(f"[BREAKOUT] Scan complete — {len(results)} artists scored")
    return {"status": "complete", "artists": results[:20], "total_scanned": len(emerging), "scan_time": now.isoformat()}


@router.get("/breakout")
async def get_breakout_artists(
    genre: str = Query(None, description="Filter by genre"),
    limit: int = Query(15, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get latest breakout artists from stored snapshots."""
    # Get the most recent snapshot for each artist
    subq = db.query(
        BreakoutSnapshot.spotify_id,
        func.max(BreakoutSnapshot.snapshot_date).label("latest"),
    ).group_by(BreakoutSnapshot.spotify_id).subquery()

    query = db.query(BreakoutSnapshot).join(
        subq,
        (BreakoutSnapshot.spotify_id == subq.c.spotify_id) &
        (BreakoutSnapshot.snapshot_date == subq.c.latest),
    )

    if genre:
        # SQLite JSON filtering — check if genre string appears in the JSON array
        query = query.filter(BreakoutSnapshot.genres.like(f"%{genre.lower()}%"))

    snapshots = query.order_by(desc(BreakoutSnapshot.momentum_score)).limit(limit).all()

    if not snapshots:
        return {"artists": [], "message": "No breakout data yet. Run a scan first.", "has_data": False}

    return {
        "artists": [{
            "name": s.name,
            "spotify_id": s.spotify_id,
            "image": s.image,
            "genres": s.genres or [],
            "followers": s.followers,
            "popularity": s.popularity,
            "momentum_score": s.momentum_score,
            "follower_delta_7d": s.follower_delta_7d,
            "popularity_delta_7d": s.popularity_delta_7d,
            "youtube_recent_views": s.youtube_recent_views,
            "youtube_subs": s.youtube_sub_count,
            "spotify_url": s.spotify_url,
            "snapshot_date": s.snapshot_date.isoformat() if s.snapshot_date else None,
        } for s in snapshots],
        "has_data": True,
        "last_scan": snapshots[0].snapshot_date.isoformat() if snapshots else None,
    }


@router.get("/artist/{spotify_id}/momentum")
async def get_artist_momentum(
    spotify_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get momentum history for a single artist."""
    snapshots = db.query(BreakoutSnapshot).filter(
        BreakoutSnapshot.spotify_id == spotify_id,
    ).order_by(desc(BreakoutSnapshot.snapshot_date)).limit(30).all()

    if not snapshots:
        return {"artist": spotify_id, "history": [], "message": "No data for this artist"}

    return {
        "artist": snapshots[0].name,
        "spotify_id": spotify_id,
        "current_score": snapshots[0].momentum_score,
        "history": [{
            "date": s.snapshot_date.isoformat(),
            "momentum_score": s.momentum_score,
            "followers": s.followers,
            "popularity": s.popularity,
            "youtube_views": s.youtube_recent_views,
        } for s in snapshots],
    }
