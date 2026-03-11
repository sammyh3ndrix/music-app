"""Billboard chart endpoints — scrapes Billboard.com via billboard.py library."""

from fastapi import APIRouter, Query, HTTPException
import time
import threading

router = APIRouter(prefix="/billboard", tags=["billboard"])

# Simple in-memory cache: {chart_name: (timestamp, data)}
_cache: dict = {}
_cache_lock = threading.Lock()
CACHE_TTL = 3600  # 1 hour


def _fetch_chart(chart_name: str, limit: int = 20) -> list:
    """Fetch a Billboard chart, with caching."""
    cache_key = f"{chart_name}:{limit}"
    with _cache_lock:
        if cache_key in _cache:
            ts, data = _cache[cache_key]
            if time.time() - ts < CACHE_TTL:
                return data

    try:
        import billboard
        chart = billboard.ChartData(chart_name, timeout=15)
        entries = []
        for i, entry in enumerate(chart[:limit]):
            entries.append({
                "rank": entry.rank or (i + 1),
                "title": entry.title,
                "artist": entry.artist,
                "image": entry.image,
                "peak_pos": entry.peakPos,
                "last_pos": entry.lastPos,
                "weeks_on_chart": entry.weeks,
                "is_new": entry.isNew,
            })

        with _cache_lock:
            _cache[cache_key] = (time.time(), entries)
        return entries
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Billboard fetch failed: {str(e)}")


@router.get("/chart")
def get_chart(
    name: str = Query("hot-100"),
    limit: int = Query(20, ge=1, le=100),
):
    """Get a Billboard chart by name. Popular charts: hot-100, billboard-200, 
    artist-100, billboard-global-200, hot-r-and-b-hip-hop-songs, hot-country-songs,
    pop-songs, rock-songs, latin-songs, dance-electronic-songs."""
    entries = _fetch_chart(name, limit)
    return {"chart": name, "entries": entries, "count": len(entries)}


@router.get("/available")
def available_charts():
    """List popular Billboard chart names."""
    return {
        "charts": [
            {"id": "hot-100", "name": "Hot 100"},
            {"id": "billboard-200", "name": "Billboard 200"},
            {"id": "billboard-global-200", "name": "Global 200"},
            {"id": "artist-100", "name": "Artist 100"},
            {"id": "hot-r-and-b-hip-hop-songs", "name": "Hot R&B/Hip-Hop"},
            {"id": "hot-country-songs", "name": "Hot Country"},
            {"id": "pop-songs", "name": "Pop Songs"},
            {"id": "rock-songs", "name": "Rock Songs"},
            {"id": "latin-songs", "name": "Latin Songs"},
            {"id": "dance-electronic-songs", "name": "Dance/Electronic"},
            {"id": "hot-alternative-songs", "name": "Alternative"},
            {"id": "hot-christian-songs", "name": "Christian"},
        ]
    }
