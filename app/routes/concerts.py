"""Concert/event lookup via Bandsintown API (free tier)."""
from fastapi import APIRouter, Query
import requests as http_requests
import os

router = APIRouter(prefix="/concerts", tags=["concerts"])

BANDSINTOWN_APP_ID = "music_intelligence_lab"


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
            formatted.append({
                "date": ev.get("datetime", "")[:10],
                "venue": venue.get("name", "Unknown"),
                "city": venue.get("city", ""),
                "region": venue.get("region", ""),
                "country": venue.get("country", ""),
                "url": ev.get("url", ""),
                "lineup": [a.get("name") for a in ev.get("lineup", [])],
            })
        return {"events": formatted, "found": len(formatted) > 0, "artist": name}
    except Exception as e:
        return {"events": [], "found": False, "error": str(e)}


@router.get("/events")
async def ticketmaster_events(
    q: str = Query("", description="Keyword/artist"),
    city: str = Query("New York", description="City"),
    state_code: str = Query("NY", description="US state code"),
    size: int = Query(20, ge=1, le=50),
):
    """Find upcoming music events via Ticketmaster Discovery API."""
    api_key = os.getenv("TICKETMASTER_API_KEY", "")
    if not api_key:
        return {"events": [], "found": False, "provider": "ticketmaster", "error": "TICKETMASTER_API_KEY missing"}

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

        r = http_requests.get(
            "https://app.ticketmaster.com/discovery/v2/events.json",
            params=params,
            timeout=12,
        )
        if r.status_code != 200:
            return {"events": [], "found": False, "provider": "ticketmaster", "error": f"ticketmaster {r.status_code}"}

        js = r.json()
        events = (((js or {}).get("_embedded") or {}).get("events") or [])
        out = []
        for ev in events:
            venue = (((ev.get("_embedded") or {}).get("venues") or [{}])[0] or {})
            image = ((ev.get("images") or [{}])[0] or {}).get("url")
            out.append({
                "id": ev.get("id"),
                "name": ev.get("name"),
                "date": ((ev.get("dates") or {}).get("start") or {}).get("localDate"),
                "time": ((ev.get("dates") or {}).get("start") or {}).get("localTime"),
                "venue": venue.get("name"),
                "city": ((venue.get("city") or {}).get("name")),
                "state": ((venue.get("state") or {}).get("stateCode")),
                "country": ((venue.get("country") or {}).get("countryCode")),
                "url": ev.get("url"),
                "image": image,
                "min_price": (((ev.get("priceRanges") or [{}])[0] or {}).get("min")),
                "max_price": (((ev.get("priceRanges") or [{}])[0] or {}).get("max")),
                "currency": (((ev.get("priceRanges") or [{}])[0] or {}).get("currency")),
            })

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


@router.get("/venues")
async def nearby_music_venues(location: str = Query("Cliffwood, NJ"), radius_m: int = Query(15000, ge=1000, le=50000)):
    """Find nearby live-music venues via Google Maps APIs (Places + Geocoding)."""
    api_key = os.getenv("GOOGLE_MAPS_API_KEY", "")
    if not api_key:
        return {"venues": [], "found": False, "provider": "google_maps", "error": "GOOGLE_MAPS_API_KEY missing"}
    try:
        # Geocode location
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

        # Nearby search for music venues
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
            out.append({
                "name": v.get("name"),
                "address": v.get("vicinity"),
                "rating": v.get("rating"),
                "user_ratings_total": v.get("user_ratings_total"),
                "open_now": (v.get("opening_hours") or {}).get("open_now"),
                "maps_url": f"https://www.google.com/maps/place/?q=place_id:{v.get('place_id')}",
                "lat": (v.get("geometry") or {}).get("location", {}).get("lat"),
                "lng": (v.get("geometry") or {}).get("location", {}).get("lng"),
            })
        return {"venues": out, "found": len(out) > 0, "provider": "google_maps", "location": location}
    except Exception as e:
        return {"venues": [], "found": False, "provider": "google_maps", "error": str(e)}
