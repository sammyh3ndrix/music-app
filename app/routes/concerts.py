"""Concert/event lookup + personalized event intelligence."""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta
from typing import Any
import os
import sqlite3

import requests as http_requests
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User

router = APIRouter(prefix="/concerts", tags=["concerts"])

BANDSINTOWN_APP_ID = "music_intelligence_lab"
DB_PATH = os.getenv(
    "MUSICDB_PATH",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"),
)

US_CITY_COORDS = {
    "new york": (40.7128, -74.0060),
    "brooklyn": (40.6782, -73.9442),
    "newark": (40.7357, -74.1724),
    "jersey city": (40.7178, -74.0431),
    "philadelphia": (39.9526, -75.1652),
    "boston": (42.3601, -71.0589),
    "washington": (38.9072, -77.0369),
    "los angeles": (34.0522, -118.2437),
    "san francisco": (37.7749, -122.4194),
    "chicago": (41.8781, -87.6298),
    "atlanta": (33.7490, -84.3880),
    "miami": (25.7617, -80.1918),
    "nashville": (36.1627, -86.7816),
    "austin": (30.2672, -97.7431),
    "seattle": (47.6062, -122.3321),
    "denver": (39.7392, -104.9903),
    "dallas": (32.7767, -96.7970),
    "houston": (29.7604, -95.3698),
    "phoenix": (33.4484, -112.0740),
    "las vegas": (36.1699, -115.1398),
}


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _safe_lower(v: Any) -> str:
    return str(v or "").strip().lower()


def _extract_artists_from_event_name(name: str) -> list[str]:
    if not name:
        return []
    parts = name.replace(" feat. ", ",").replace(" featuring ", ",").replace(" with ", ",").split("-")[0]
    seps = [",", "&", " x ", " + ", " and "]
    candidates = [parts]
    for sep in seps:
        nxt: list[str] = []
        for c in candidates:
            nxt.extend(c.split(sep))
        candidates = nxt
    out = []
    for c in candidates:
        clean = c.strip()
        if clean and len(clean) <= 80 and not any(k in clean.lower() for k in ["tour", "live", "festival"]):
            out.append(clean)
    return list(dict.fromkeys(out))[:4]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    lat1_r, lat2_r = radians(lat1), radians(lat2)
    a = sin(dlat / 2) ** 2 + cos(lat1_r) * cos(lat2_r) * sin(dlon / 2) ** 2
    return 6371.0 * 2 * asin(sqrt(a))


def _infer_event_type(event: dict[str, Any]) -> str:
    name = _safe_lower(event.get("name"))
    venue = _safe_lower(event.get("venue"))
    pop = int(event.get("popularity_proxy") or 0)
    genres = [_safe_lower(g) for g in (event.get("genres") or [])]

    if any(k in name for k in ["festival", "fest", "weekender", "carnival"]) or any("festival" in g for g in genres):
        return "festival"
    if any(k in venue for k in ["club", "lounge", "bar", "basement"]):
        return "club"
    if any(k in venue for k in ["arena", "stadium", "center"]) or pop >= 78:
        return "arena"
    if pop <= 35 or any(k in venue for k in ["room", "hall", "theatre", "theater", "house"]):
        return "small_venue"
    return "headline"


def _popularity_level(score: int) -> str:
    if score >= 80:
        return "mainstream"
    if score >= 60:
        return "popular"
    if score >= 40:
        return "rising"
    return "underground"


def _date_in_window(local_date: str | None, window: str) -> bool:
    if not local_date:
        return True
    try:
        dt = datetime.strptime(local_date, "%Y-%m-%d")
    except Exception:
        return True

    now = datetime.now()
    if window == "tonight":
        return dt.date() == now.date()
    if window == "this_week":
        return dt <= (now + timedelta(days=7))
    if window == "this_month":
        return dt <= (now + timedelta(days=31))
    return True


def _derive_search_artist_signals(user_id: int, limit: int = 80) -> list[str]:
    try:
        conn = _get_conn()
        rows = conn.execute(
            "SELECT query FROM user_events WHERE user_id = ? AND event_type = 'search' AND query IS NOT NULL ORDER BY timestamp DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
        conn.close()
    except Exception:
        return []

    seeds: list[str] = []
    for r in rows:
        q = str(r["query"] or "").strip()
        if not q:
            continue
        tokens = [t for t in q.replace("/", " ").replace("|", " ").split() if len(t) > 2]
        if not tokens:
            continue
        seeds.append(" ".join(tokens[:3]))
    return list(dict.fromkeys(seeds))[:12]


def _get_spotify_top_artists(user: User, db: Session) -> list[dict[str, Any]]:
    # Keep this route resilient: if Spotify is not linked/expired, return empty signals instead of failing.
    if not getattr(user, "spotify_access_token", None):
        return []

    try:
        from app.routes.stats import spotify_headers

        headers = spotify_headers(user, db)
        resp = http_requests.get(
            "https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=15",
            headers=headers,
            timeout=8,
        )
        if resp.status_code != 200:
            return []
        items = (resp.json() or {}).get("items") or []
        out = []
        for idx, item in enumerate(items):
            out.append(
                {
                    "name": item.get("name"),
                    "genres": item.get("genres") or [],
                    "popularity": item.get("popularity") or 0,
                    "rank": idx + 1,
                }
            )
        return out
    except Exception:
        return []


def _clean_ticket_url(url: str) -> str:
    """Extract direct ticket URL from affiliate redirects."""
    if not url:
        return ""
    from urllib.parse import unquote, urlparse, parse_qs
    try:
        if "evyy.net" in url or "redirect" in url.lower():
            parsed = urlparse(url)
            qs = parse_qs(parsed.query)
            if "u" in qs:
                return unquote(qs["u"][0])
            if "url" in qs:
                return unquote(qs["url"][0])
        return url
    except Exception:
        return url


def _normalize_ticketmaster_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for ev in events:
        venue = (((ev.get("_embedded") or {}).get("venues") or [{}])[0] or {})
        images = ev.get("images") or []
        price = ((ev.get("priceRanges") or [{}])[0] or {})
        attractions = ((ev.get("_embedded") or {}).get("attractions") or [])
        attraction_names = [a.get("name") for a in attractions if a.get("name")]

        out.append(
            {
                "id": ev.get("id"),
                "name": ev.get("name") or "Untitled Event",
                "date": ((ev.get("dates") or {}).get("start") or {}).get("localDate"),
                "time": ((ev.get("dates") or {}).get("start") or {}).get("localTime"),
                "venue": venue.get("name") or "Venue TBA",
                "city": ((venue.get("city") or {}).get("name")) or "Unknown City",
                "state": ((venue.get("state") or {}).get("stateCode")) or "",
                "country": ((venue.get("country") or {}).get("countryCode")) or "US",
                "url": _clean_ticket_url(ev.get("url") or ""),
                "image": (images[0] or {}).get("url") if images else None,
                "min_price": price.get("min"),
                "max_price": price.get("max"),
                "currency": price.get("currency") or "USD",
                "genres": [
                    ((ev.get("classifications") or [{}])[0] or {}).get("genre", {}).get("name"),
                    ((ev.get("classifications") or [{}])[0] or {}).get("segment", {}).get("name"),
                    ((ev.get("classifications") or [{}])[0] or {}).get("subGenre", {}).get("name"),
                ],
                "artists": attraction_names,
                "popularity_proxy": int(((ev.get("classifications") or [{}])[0] or {}).get("primary") is True) * 55
                + min(45, len(attraction_names) * 10),
            }
        )
    return out


def _unique_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for e in events:
        key = str(e.get("id") or f"{e.get('name','')}-{e.get('date','')}-{e.get('venue','')}").lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(e)
    return out


def _enrich_and_score_event(
    event: dict[str, Any],
    user_city: str,
    user_state: str,
    top_artists: list[str],
    searched_artists: list[str],
    top_genres: list[str],
    similar_artists: list[str],
    followed_artists: list[str],
    max_distance_km: int,
    mode: str,
) -> dict[str, Any]:
    event_artists = [a for a in (event.get("artists") or []) if a] or _extract_artists_from_event_name(event.get("name") or "")
    event_genres = [g for g in (event.get("genres") or []) if g and g != "Undefined"]

    ta = {_safe_lower(a) for a in top_artists}
    sa = {_safe_lower(a) for a in searched_artists}
    sg = {_safe_lower(g) for g in top_genres}
    sim = {_safe_lower(a) for a in similar_artists}
    fa = {_safe_lower(a) for a in followed_artists}

    artist_lowers = {_safe_lower(a) for a in event_artists}
    genre_lowers = {_safe_lower(g) for g in event_genres}

    followed_hit = len(artist_lowers & fa)
    favorite_hit = len(artist_lowers & ta)
    search_hit = len(artist_lowers & sa)
    similar_hit = len(artist_lowers & sim)
    genre_hit = len(genre_lowers & sg)

    user_affinity_score = min(100, followed_hit * 36 + favorite_hit * 22 + search_hit * 16 + genre_hit * 10)
    discovery_score = min(100, similar_hit * 28 + max(0, 55 - user_affinity_score // 2))

    # distance heuristic from city coordinates
    event_city = _safe_lower(event.get("city"))
    user_city_k = _safe_lower(user_city)
    distance_km = None
    if user_city_k in US_CITY_COORDS and event_city in US_CITY_COORDS:
        u_lat, u_lng = US_CITY_COORDS[user_city_k]
        e_lat, e_lng = US_CITY_COORDS[event_city]
        distance_km = round(_haversine_km(u_lat, u_lng, e_lat, e_lng), 1)
    elif user_city_k == event_city and _safe_lower(user_state) == _safe_lower(event.get("state")):
        distance_km = 8.0

    distance_score = 0
    if distance_km is not None:
        if distance_km <= 20:
            distance_score = 20
        elif distance_km <= 60:
            distance_score = 12
        elif distance_km <= max_distance_km:
            distance_score = 5
        else:
            distance_score = -20

    popularity = int(event.get("popularity_proxy") or 0)
    popularity_score = min(12, popularity // 7)

    mode_bonus = 0
    if mode == "known":
        mode_bonus = favorite_hit * 10 + followed_hit * 14 - similar_hit * 2
    elif mode == "discover":
        mode_bonus = similar_hit * 12 + (1 if user_affinity_score < 40 else 0) * 10 - favorite_hit * 5
    else:
        mode_bonus = favorite_hit * 6 + similar_hit * 6

    raw = user_affinity_score * 0.58 + discovery_score * 0.25 + distance_score + popularity_score + mode_bonus
    match_score = int(max(0, min(100, round(raw))))

    matched_genres = sorted(set(g for g in event_genres if _safe_lower(g) in sg))
    related_artists = sorted(
        set(a for a in event_artists if _safe_lower(a) in (ta | sa | sim | fa))
    )[:5]

    if followed_hit > 0:
        reason = "You follow this artist and they are on tour"
    elif favorite_hit > 0:
        reason = "One of your top artists is performing"
    elif genre_hit > 0 and similar_hit > 0:
        reason = "Strong genre + similar artist match"
    elif genre_hit > 0:
        reason = "Matches your top listening genres"
    elif similar_hit > 0:
        reason = "Great discovery pick based on similar artists"
    else:
        reason = "Trending live event near your taste profile"

    enriched = {
        **event,
        "event_type": _infer_event_type(event),
        "distance_km": distance_km,
        "matched_genres": matched_genres,
        "related_artists": related_artists,
        "popularity_level": _popularity_level(popularity),
        "user_affinity_score": int(max(0, min(100, round(user_affinity_score)))),
        "discovery_score": int(max(0, min(100, round(discovery_score)))),
        "match_score": match_score,
        "reason": reason,
    }
    return enriched


@router.get("/artist")
async def artist_concerts(name: str = Query(...), location: str = Query("New Jersey")):
    """Find upcoming concerts for an artist near a location."""
    try:
        encoded = name.replace(" ", "%20")
        r = http_requests.get(
            f"https://rest.bandsintown.com/artists/{encoded}/events?app_id={BANDSINTOWN_APP_ID}",
            timeout=8,
        )
        if r.status_code != 200:
            return {"events": [], "found": False}
        events = r.json()
        if not isinstance(events, list):
            return {"events": [], "found": False}

        formatted = []
        for ev in events[:10]:
            venue = ev.get("venue", {})
            formatted.append(
                {
                    "date": ev.get("datetime", "")[:10],
                    "venue": venue.get("name", "Unknown"),
                    "city": venue.get("city", ""),
                    "region": venue.get("region", ""),
                    "country": venue.get("country", ""),
                    "url": ev.get("url", ""),
                    "lineup": [a.get("name") for a in ev.get("lineup", [])],
                }
            )
        return {"events": formatted, "found": len(formatted) > 0, "artist": name}
    except Exception as e:
        return {"events": [], "found": False, "error": str(e)}


@router.get("/events")
async def ticketmaster_events(
    q: str = Query("", description="Keyword/artist"),
    city: str = Query("", description="City"),
    state_code: str = Query("", description="US state code"),
    genre: str = Query("", description="Genre filter (e.g. Hip-Hop/Rap, Rock, Pop)"),
    size: int = Query(20, ge=1, le=50),
):
    """Find upcoming music events via Ticketmaster Discovery API."""
    api_key = os.getenv("TICKETMASTER_API_KEY", "")
    if not api_key:
        return {"events": [], "found": False, "provider": "ticketmaster", "error": "TICKETMASTER_API_KEY missing"}

    # Ticketmaster genre name mapping
    TM_GENRE_MAP = {
        "hip hop / rap": "Hip-Hop/Rap", "hip hop/rap": "Hip-Hop/Rap", "hip hop": "Hip-Hop/Rap",
        "rap": "Hip-Hop/Rap", "r&b": "R&B", "rnb": "R&B", "r&b / soul": "R&B",
        "pop": "Pop", "rock": "Rock", "alternative": "Alternative", "country": "Country",
        "edm": "Dance/Electronic", "electronic": "Dance/Electronic", "dance": "Dance/Electronic",
        "latin": "Latin", "jazz": "Jazz", "blues": "Blues", "metal": "Metal",
        "reggae": "Reggae", "classical": "Classical", "folk": "Folk", "world": "World",
        "gospel": "Religious", "punk": "Rock",
    }

    try:
        params = {
            "apikey": api_key,
            "classificationName": "music",
            "sort": "date,asc",
            "size": size,
            "countryCode": "US",
        }
        if q.strip():
            params["keyword"] = q.strip()
        if city.strip():
            params["city"] = city.strip()
        if state_code.strip():
            params["stateCode"] = state_code.strip().upper()
        if genre.strip():
            mapped = TM_GENRE_MAP.get(genre.strip().lower(), genre.strip())
            params["genreId"] = ""  # remove if using classificationGenre
            # Ticketmaster uses 'classificationGenre' or 'keyword' for genre filtering
            # classificationGenre doesn't always work, so we use subGenre approach
            params["keyword"] = f"{params.get('keyword', '')} {mapped}".strip()

        r = http_requests.get(
            "https://app.ticketmaster.com/discovery/v2/events.json",
            params=params,
            timeout=12,
        )
        if r.status_code != 200:
            return {"events": [], "found": False, "provider": "ticketmaster", "error": f"ticketmaster {r.status_code}"}

        js = r.json()
        events = (((js or {}).get("_embedded") or {}).get("events") or [])
        out = _normalize_ticketmaster_events(events)

        return {
            "events": out,
            "found": len(out) > 0,
            "provider": "ticketmaster",
            "query": q,
            "city": city,
            "state_code": state_code,
        }
    except Exception as e:
        return {"events": [], "found": False, "provider": "ticketmaster", "error": str(e)}


@router.get("/intelligence")
async def personalized_event_intelligence(
    city: str = Query("New York"),
    state_code: str = Query("NY"),
    date_window: str = Query("this_month", pattern="^(tonight|this_week|this_month|any)$"),
    max_distance_km: int = Query(120, ge=10, le=1500),
    genre: str = Query("all"),
    max_price: int = Query(0, ge=0),
    venue_size: str = Query("all", pattern="^(all|small|mid|large)$"),
    event_type: str = Query("all", pattern="^(all|headline|festival|small_venue|club|arena)$"),
    only_followed: bool = Query(False),
    discovery_mode: str = Query("mix", pattern="^(known|mix|discover)$"),
    q: str = Query(""),
    size: int = Query(45, ge=10, le=70),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Personalized live events feed with ranking + sectioning for the Events tab."""
    api_key = os.getenv("TICKETMASTER_API_KEY", "")
    if not api_key:
        return {
            "sections": {
                "for_you": [],
                "near_you": [],
                "artists_you_follow_on_tour": [],
                "similar_artists_live": [],
                "trending_shows": [],
                "genre_nights_festivals": [],
            },
            "filters_applied": {
                "date_window": date_window,
                "max_distance_km": max_distance_km,
                "genre": genre,
                "max_price": max_price,
                "venue_size": venue_size,
                "event_type": event_type,
                "only_followed": only_followed,
                "discovery_mode": discovery_mode,
            },
            "found": False,
            "error": "TICKETMASTER_API_KEY missing",
        }

    tm_params = {
        "apikey": api_key,
        "classificationName": "music",
        "sort": "date,asc",
        "size": size,
        "countryCode": "US",
    }
    if city.strip():
        tm_params["city"] = city.strip()
    if state_code.strip():
        tm_params["stateCode"] = state_code.strip().upper()
    if q.strip():
        tm_params["keyword"] = q.strip()

    try:
        tm_resp = http_requests.get(
            "https://app.ticketmaster.com/discovery/v2/events.json",
            params=tm_params,
            timeout=12,
        )
        tm_events = (((tm_resp.json() or {}).get("_embedded") or {}).get("events") or []) if tm_resp.status_code == 200 else []
    except Exception:
        tm_events = []

    events = _normalize_ticketmaster_events(tm_events)

    spotify_top = _get_spotify_top_artists(user, db)
    top_artists = [a.get("name") for a in spotify_top if a.get("name")][:12]
    top_genres = [g for a in spotify_top for g in (a.get("genres") or [])]

    if not top_genres:
        profile_genres = []
        if isinstance(user.onboarding_genres, list):
            profile_genres.extend([str(g) for g in user.onboarding_genres if g])
        identity = user.listening_identity or {}
        if isinstance(identity, dict):
            profile_genres.extend([str(g) for g in identity.get("genres") or []])
        top_genres = profile_genres[:12]

    searched_artists = _derive_search_artist_signals(user.id)

    # Safe local fallback for similarity seeds (no hard dependency on external discovery service).
    similar_artists = list(dict.fromkeys(searched_artists[:6] + top_artists[3:9]))

    followed_artists = list(dict.fromkeys(top_artists[:5] + searched_artists[:3]))

    enriched = [
        _enrich_and_score_event(
            event=e,
            user_city=city,
            user_state=state_code,
            top_artists=top_artists,
            searched_artists=searched_artists,
            top_genres=top_genres,
            similar_artists=similar_artists,
            followed_artists=followed_artists,
            max_distance_km=max_distance_km,
            mode=discovery_mode,
        )
        for e in events
    ]

    def _passes_filters(ev: dict[str, Any]) -> bool:
        if not _date_in_window(ev.get("date"), date_window):
            return False
        if max_price > 0 and (ev.get("max_price") or ev.get("min_price") or 10**9) > max_price:
            return False
        if genre != "all":
            if not any(genre.lower() in _safe_lower(g) for g in (ev.get("genres") or [])):
                return False
        if event_type != "all" and ev.get("event_type") != event_type:
            return False
        if only_followed and not any(_safe_lower(a) in {_safe_lower(x) for x in followed_artists} for a in (ev.get("artists") or [])):
            return False
        dist = ev.get("distance_km")
        if dist is not None and dist > max_distance_km:
            return False

        if venue_size != "all":
            et = ev.get("event_type")
            if venue_size == "small" and et not in {"club", "small_venue"}:
                return False
            if venue_size == "mid" and et not in {"headline"}:
                return False
            if venue_size == "large" and et not in {"arena", "festival"}:
                return False
        return True

    enriched = [e for e in enriched if _passes_filters(e)]
    enriched = _unique_events(enriched)

    for_you = sorted(enriched, key=lambda e: (e.get("match_score") or 0), reverse=True)

    near_you = sorted(
        enriched,
        key=lambda e: ((e.get("distance_km") if e.get("distance_km") is not None else 9999), -(e.get("match_score") or 0)),
    )

    followed_set = {_safe_lower(a) for a in followed_artists}
    artists_you_follow_on_tour = [
        e for e in enriched if any(_safe_lower(a) in followed_set for a in (e.get("artists") or []))
    ]
    artists_you_follow_on_tour.sort(key=lambda e: e.get("match_score") or 0, reverse=True)

    similar_set = {_safe_lower(a) for a in similar_artists}
    similar_artists_live = [
        e for e in enriched if any(_safe_lower(a) in similar_set for a in (e.get("artists") or []))
    ]
    similar_artists_live.sort(key=lambda e: (e.get("discovery_score") or 0), reverse=True)

    trending_shows = sorted(enriched, key=lambda e: ((e.get("popularity_level") in {"mainstream", "popular"}), (e.get("match_score") or 0)), reverse=True)

    genre_nights_festivals = [
        e
        for e in enriched
        if e.get("event_type") == "festival"
        or any(k in _safe_lower(e.get("name")) for k in ["night", "fest", "party", "takeover"])
    ]
    genre_nights_festivals.sort(key=lambda e: (e.get("match_score") or 0), reverse=True)

    summary = {
        "signal_summary": {
            "top_artists": top_artists[:8],
            "searched_artists": searched_artists[:8],
            "top_genres": list(dict.fromkeys(top_genres))[:8],
            "similar_artists": similar_artists[:8],
        },
        "totals": {
            "events_considered": len(events),
            "events_after_filters": len(enriched),
        },
    }

    return {
        "sections": {
            "for_you": for_you[:18],
            "near_you": near_you[:12],
            "artists_you_follow_on_tour": artists_you_follow_on_tour[:12],
            "similar_artists_live": similar_artists_live[:12],
            "trending_shows": trending_shows[:12],
            "genre_nights_festivals": genre_nights_festivals[:12],
        },
        "filters_applied": {
            "city": city,
            "state_code": state_code,
            "date_window": date_window,
            "max_distance_km": max_distance_km,
            "genre": genre,
            "max_price": max_price,
            "venue_size": venue_size,
            "event_type": event_type,
            "only_followed": only_followed,
            "discovery_mode": discovery_mode,
            "q": q,
        },
        "summary": summary,
        "found": len(enriched) > 0,
        "provider": "ticketmaster+signals",
    }


@router.get("/venues")
async def nearby_music_venues(location: str = Query("Cliffwood, NJ"), radius_m: int = Query(15000, ge=1000, le=50000)):
    """Find nearby live-music venues via Google Maps APIs (Places + Geocoding)."""
    api_key = os.getenv("GOOGLE_MAPS_API_KEY", "")
    if not api_key:
        return {"venues": [], "found": False, "provider": "google_maps", "error": "GOOGLE_MAPS_API_KEY missing"}
    try:
        g = http_requests.get(
            "https://maps.googleapis.com/maps/api/geocode/json",
            params={"address": location, "key": api_key},
            timeout=10,
        )
        gjs = g.json()
        results = gjs.get("results", [])
        if not results:
            return {"venues": [], "found": False, "provider": "google_maps"}
        loc = results[0]["geometry"]["location"]
        latlng = f"{loc['lat']},{loc['lng']}"

        q = http_requests.get(
            "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
            params={
                "location": latlng,
                "radius": radius_m,
                "keyword": "live music venue concert hall",
                "key": api_key,
            },
            timeout=12,
        )
        js = q.json()
        out = []
        for v in (js.get("results") or [])[:15]:
            out.append(
                {
                    "name": v.get("name"),
                    "address": v.get("vicinity"),
                    "rating": v.get("rating"),
                    "user_ratings_total": v.get("user_ratings_total"),
                    "open_now": (v.get("opening_hours") or {}).get("open_now"),
                    "maps_url": f"https://www.google.com/maps/place/?q=place_id:{v.get('place_id')}",
                    "lat": (v.get("geometry") or {}).get("location", {}).get("lat"),
                    "lng": (v.get("geometry") or {}).get("location", {}).get("lng"),
                }
            )
        return {"venues": out, "found": len(out) > 0, "provider": "google_maps", "location": location}
    except Exception as e:
        return {"venues": [], "found": False, "provider": "google_maps", "error": str(e)}
