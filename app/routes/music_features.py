"""Advanced music features: mood playlists, roast, release radar, bridge, BPM match, etc."""
from fastapi import APIRouter, Query, Depends
from sqlalchemy.orm import Session
from app.routes.spotify import get_spotify_headers
from app.auth import get_current_user
from app.database import get_db
from app.models import User
import requests as http_requests
import os, random, json
from openai import OpenAI

router = APIRouter(prefix="/features", tags=["features"])

def _openai():
    return OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))

def _spotify_get(path, headers, params=None):
    r = http_requests.get(f"https://api.spotify.com/v1{path}", headers=headers, params=params or {}, timeout=10)
    return r.json() if r.status_code == 200 else {}

def _get_headers(user: User, db: Session):
    try:
        return get_spotify_headers(user, db)
    except:
        return None

# ---- MOOD PLAYLIST ----
@router.get("/mood-playlist")
async def mood_playlist(mood: str = Query(...), limit: int = Query(20, ge=5, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Generate a playlist based on mood keywords."""
    headers = _get_headers(user, db)
    if not headers:
        return {"tracks": [], "error": "Spotify not configured"}
    mood_seeds = {
        "chill": {"max_energy": 0.4, "min_valence": 0.3, "target_tempo": 90},
        "hype": {"min_energy": 0.8, "min_valence": 0.6, "target_tempo": 140},
        "sad": {"max_energy": 0.4, "max_valence": 0.3, "target_tempo": 80},
        "focus": {"target_energy": 0.5, "max_speechiness": 0.1, "target_tempo": 110},
        "party": {"min_energy": 0.7, "min_danceability": 0.7, "target_tempo": 125},
        "romantic": {"max_energy": 0.5, "min_valence": 0.4, "target_tempo": 95},
        "workout": {"min_energy": 0.8, "min_tempo": 130},
        "night": {"max_energy": 0.5, "target_valence": 0.4, "target_tempo": 100},
        "rage": {"min_energy": 0.9, "max_valence": 0.3, "target_tempo": 150},
        "summer": {"min_energy": 0.6, "min_valence": 0.7, "target_tempo": 115},
    }
    params = {"limit": limit, "market": "US"}
    ml = mood.lower().strip()
    for key, vals in mood_seeds.items():
        if key in ml:
            params.update(vals)
            break
    # Get user top artists for seed
    top = _spotify_get("/me/top/artists", headers, {"limit": 5, "time_range": "medium_term"})
    seed_artists = [a["id"] for a in (top.get("items") or [])[:2]]
    # Genre seeds
    genres = ["pop", "hip-hop", "r-n-b"]
    if "rap" in ml or "hip" in ml: genres = ["hip-hop", "rap"]
    elif "rock" in ml: genres = ["rock", "alt-rock"]
    elif "jazz" in ml: genres = ["jazz"]
    elif "electronic" in ml or "edm" in ml: genres = ["electronic", "edm"]
    params["seed_genres"] = ",".join(genres[:3])
    if seed_artists:
        params["seed_artists"] = ",".join(seed_artists[:2])
    recs = _spotify_get("/recommendations", headers, params)
    tracks = []
    for t in (recs.get("tracks") or []):
        tracks.append({
            "title": t["name"], "artist": ", ".join(a["name"] for a in t["artists"]),
            "album": t.get("album", {}).get("name"),
            "artwork": (t.get("album", {}).get("images") or [{}])[0].get("url"),
            "preview_url": t.get("preview_url"),
            "spotify_id": t["id"],
            "duration_ms": t.get("duration_ms"),
        })
    return {"tracks": tracks, "mood": mood, "count": len(tracks)}

# ---- RELEASE RADAR ----
@router.get("/release-radar")
async def release_radar(limit: int = Query(20), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """New releases from followed/top artists."""
    headers = _get_headers(user, db)
    if not headers:
        return {"releases": [], "error": "Spotify not configured"}
    new = _spotify_get("/browse/new-releases", headers, {"limit": limit, "country": "US"})
    releases = []
    for a in (new.get("albums", {}).get("items") or []):
        releases.append({
            "name": a["name"], "artist": ", ".join(ar["name"] for ar in a["artists"]),
            "type": a.get("album_type"), "release_date": a.get("release_date"),
            "artwork": (a.get("images") or [{}])[0].get("url"),
            "spotify_url": a.get("external_urls", {}).get("spotify"),
            "total_tracks": a.get("total_tracks"),
        })
    return {"releases": releases, "count": len(releases)}

# ---- BPM/KEY MATCH ----
@router.get("/bpm-match")
async def bpm_key_match(track_id: str = Query(...), limit: int = Query(10), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Find tracks with compatible BPM/key for DJ mixing."""
    headers = _get_headers(user, db)
    if not headers:
        return {"matches": [], "error": "Spotify not configured"}
    # Get audio features of source track
    feat = _spotify_get(f"/audio-features/{track_id}", headers)
    if not feat or "tempo" not in feat:
        return {"matches": [], "error": "Could not get audio features"}
    bpm = feat["tempo"]
    key = feat.get("key", 0)
    mode = feat.get("mode", 1)
    energy = feat.get("energy", 0.5)
    # Compatible keys (Camelot wheel neighbors)
    # Get recommendations with similar tempo
    params = {
        "seed_tracks": track_id, "limit": limit * 2, "market": "US",
        "min_tempo": bpm - 5, "max_tempo": bpm + 5,
        "target_energy": energy,
    }
    recs = _spotify_get("/recommendations", headers, params)
    matches = []
    for t in (recs.get("tracks") or []):
        tf = _spotify_get(f"/audio-features/{t['id']}", headers)
        if not tf: continue
        key_match = tf.get("key") == key or abs(tf.get("key", 99) - key) in [0, 1, 5, 7]
        matches.append({
            "title": t["name"], "artist": ", ".join(a["name"] for a in t["artists"]),
            "bpm": round(tf.get("tempo", 0), 1), "key": tf.get("key"), "mode": tf.get("mode"),
            "energy": round(tf.get("energy", 0), 2),
            "key_compatible": key_match,
            "artwork": (t.get("album", {}).get("images") or [{}])[0].get("url"),
            "preview_url": t.get("preview_url"), "spotify_id": t["id"],
        })
    matches.sort(key=lambda x: (not x["key_compatible"], abs(x["bpm"] - bpm)))
    return {"matches": matches[:limit], "source_bpm": round(bpm, 1), "source_key": key, "source_mode": mode}

# ---- MUSIC ROAST ----
@router.get("/roast")
async def music_roast(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """AI roast of user's music taste."""
    headers = _get_headers(user, db)
    if not headers:
        return {"roast": "Can't roast what I can't see. Connect Spotify first.", "error": "Spotify not configured"}
    top_tracks = _spotify_get("/me/top/tracks", headers, {"limit": 20, "time_range": "medium_term"})
    top_artists = _spotify_get("/me/top/artists", headers, {"limit": 15, "time_range": "medium_term"})
    tracks_list = [f"{t['name']} by {', '.join(a['name'] for a in t['artists'])}" for t in (top_tracks.get("items") or [])]
    artists_list = [a["name"] for a in (top_artists.get("items") or [])]
    genres = []
    for a in (top_artists.get("items") or []):
        genres.extend(a.get("genres", []))
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": "You are a brutally funny music critic. Roast the user's music taste based on their listening data. Be specific about their artists and songs. Use humor, sarcasm, and pop culture references. Keep it under 300 words. End with one genuine compliment."
        }, {
            "role": "user",
            "content": f"Top tracks: {', '.join(tracks_list[:15])}\nTop artists: {', '.join(artists_list)}\nTop genres: {', '.join(list(set(genres))[:10])}"
        }],
        max_tokens=500,
    )
    roast = resp.choices[0].message.content
    return {
        "roast": roast,
        "top_artists": artists_list[:5],
        "top_genres": list(set(genres))[:5],
        "track_count": len(tracks_list),
    }

# ---- SONG BRIDGE ----
@router.get("/bridge")
async def song_bridge(start: str = Query(...), end: str = Query(...)):
    """Find a chain of artists/tracks connecting two points."""
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": "You are a music expert. Given a start and end point (artist, genre, or song), create a chain of 5-7 steps that musically connects them. Each step should be an artist or song that bridges to the next. Format as JSON array of objects with keys: step (number), artist, song (optional), reason (why this connects to next)."
        }, {
            "role": "user",
            "content": f"Connect: {start} -> {end}"
        }],
        max_tokens=600,
    )
    try:
        text = resp.choices[0].message.content
        # Extract JSON from response
        import re
        match = re.search(r'\[.*\]', text, re.DOTALL)
        if match:
            chain = json.loads(match.group())
        else:
            chain = [{"step": 1, "artist": start, "reason": "Starting point"}, {"step": 2, "artist": end, "reason": "Destination"}]
    except:
        chain = [{"step": 1, "artist": start, "reason": "Starting point"}, {"step": 2, "artist": end, "reason": "Destination"}]
    return {"chain": chain, "start": start, "end": end, "steps": len(chain)}

# ---- CONCERT PREDICTIONS ----
@router.get("/concert-predict")
async def concert_predict(artist: str = Query(...), location: str = Query("New Jersey")):
    """Predict upcoming tour likelihood based on patterns."""
    import requests as req
    encoded = artist.replace(" ", "%20")
    r = req.get(f"https://rest.bandsintown.com/artists/{encoded}/events?app_id=music_intelligence_lab", timeout=8)
    events = r.json() if r.status_code == 200 and isinstance(r.json(), list) else []
    past = req.get(f"https://rest.bandsintown.com/artists/{encoded}/events?app_id=music_intelligence_lab&date=past", timeout=8)
    past_events = past.json() if past.status_code == 200 and isinstance(past.json(), list) else []
    upcoming_near = [e for e in events if location.lower() in (e.get("venue", {}).get("region", "") + e.get("venue", {}).get("city", "")).lower()]
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": "You are a concert prediction analyst. Based on touring data, predict when this artist might tour near the user's location. Be specific with timeframes. Keep it under 150 words."
        }, {
            "role": "user",
            "content": f"Artist: {artist}\nLocation: {location}\nUpcoming events total: {len(events)}\nUpcoming near location: {len(upcoming_near)}\nPast events found: {len(past_events)}\nUpcoming near: {json.dumps(upcoming_near[:3])}"
        }],
        max_tokens=250,
    )
    return {
        "prediction": resp.choices[0].message.content,
        "upcoming_total": len(events),
        "upcoming_nearby": upcoming_near[:5],
        "artist": artist, "location": location,
    }

# ---- PLAYLIST SURGERY ----
@router.get("/playlist-surgery")
async def playlist_surgery(playlist_id: str = Query(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Analyze a playlist and suggest improvements."""
    headers = _get_headers(user, db)
    if not headers:
        return {"error": "Spotify not configured"}
    pl = _spotify_get(f"/playlists/{playlist_id}", headers, {"fields": "name,tracks.items(track(name,id,artists,popularity,duration_ms))", "limit": 50})
    tracks = []
    for item in (pl.get("tracks", {}).get("items") or []):
        t = item.get("track")
        if t:
            tracks.append({"name": t["name"], "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                           "popularity": t.get("popularity", 0), "id": t["id"]})
    if not tracks:
        return {"error": "Playlist empty or not found"}
    avg_pop = sum(t["popularity"] for t in tracks) / len(tracks)
    outliers = [t for t in tracks if abs(t["popularity"] - avg_pop) > 30]
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": "You are a playlist curator. Analyze this playlist and suggest improvements: which tracks to remove (outliers), what's missing, flow issues. Be specific. Format with sections: Diagnosis, Remove, Add, Flow Tips. Keep under 300 words."
        }, {
            "role": "user",
            "content": f"Playlist: {pl.get('name', 'Unknown')}\nTracks ({len(tracks)}): {json.dumps(tracks[:30])}\nAvg popularity: {avg_pop:.0f}\nOutliers: {json.dumps(outliers)}"
        }],
        max_tokens=500,
    )
    return {
        "analysis": resp.choices[0].message.content,
        "playlist_name": pl.get("name"),
        "track_count": len(tracks),
        "avg_popularity": round(avg_pop, 1),
        "outliers": outliers,
    }

# ---- SAMPLE DETECTION ----
@router.get("/samples")
async def sample_detection(track: str = Query(...), artist: str = Query("")):
    """Find sample information for a track using AI knowledge."""
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": "You are a music sample expert (like WhoSampled). Given a song, list known samples: what it samples, what has sampled it. Format as JSON with keys: samples_used (array of {original_song, original_artist, element}), sampled_by (array of {song, artist}). Only include confirmed/well-known samples. If unsure, say so."
        }, {
            "role": "user",
            "content": f"Song: {track}" + (f" by {artist}" if artist else "")
        }],
        max_tokens=500,
    )
    try:
        text = resp.choices[0].message.content
        import re
        match = re.search(r'\{.*\}', text, re.DOTALL)
        if match:
            data = json.loads(match.group())
        else:
            data = {"samples_used": [], "sampled_by": [], "note": text}
    except:
        data = {"samples_used": [], "sampled_by": [], "note": resp.choices[0].message.content}
    return {"track": track, "artist": artist, **data}

# ---- LISTENING TIMELINE ----
@router.get("/timeline")
async def listening_timeline(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get user's recent listening organized by time periods."""
    headers = _get_headers(user, db)
    if not headers:
        return {"error": "Spotify not configured"}
    periods = {}
    for tr, label in [("short_term", "Last 4 Weeks"), ("medium_term", "Last 6 Months"), ("long_term", "All Time")]:
        top = _spotify_get("/me/top/tracks", headers, {"limit": 10, "time_range": tr})
        artists = _spotify_get("/me/top/artists", headers, {"limit": 5, "time_range": tr})
        periods[label] = {
            "tracks": [{"title": t["name"], "artist": ", ".join(a["name"] for a in t["artists"]),
                        "artwork": (t.get("album", {}).get("images") or [{}])[0].get("url")}
                       for t in (top.get("items") or [])],
            "artists": [{"name": a["name"], "image": (a.get("images") or [{}])[0].get("url"),
                        "genres": a.get("genres", [])}
                       for a in (artists.get("items") or [])],
        }
    return {"timeline": periods}

# ---- MUSIC QUIZ ----
@router.get("/quiz")
async def music_quiz(topic: str = Query("general music"), difficulty: str = Query("medium")):
    """Generate a music trivia quiz."""
    client = _openai()
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "system",
            "content": f"Generate a {difficulty} difficulty music trivia quiz about: {topic}. Return exactly 5 questions as JSON array. Each object: question, options (array of 4), correct_index (0-3), fun_fact (short). Make questions engaging and specific."
        }, {
            "role": "user",
            "content": f"Topic: {topic}, Difficulty: {difficulty}"
        }],
        max_tokens=800,
    )
    try:
        text = resp.choices[0].message.content
        import re
        match = re.search(r'\[.*\]', text, re.DOTALL)
        questions = json.loads(match.group()) if match else []
    except:
        questions = []
    return {"questions": questions, "topic": topic, "difficulty": difficulty, "count": len(questions)}

# ---- TASTE MATCH ----
@router.get("/taste-match")
async def taste_match(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Analyze user's taste profile for matching."""
    headers = _get_headers(user, db)
    if not headers:
        return {"error": "Spotify not configured"}
    top_artists = _spotify_get("/me/top/artists", headers, {"limit": 20, "time_range": "medium_term"})
    top_tracks = _spotify_get("/me/top/tracks", headers, {"limit": 20, "time_range": "medium_term"})
    genres = []
    for a in (top_artists.get("items") or []):
        genres.extend(a.get("genres", []))
    from collections import Counter
    genre_counts = Counter(genres).most_common(10)
    # Calculate taste fingerprint
    energy_vals = []
    valence_vals = []
    track_ids = [t["id"] for t in (top_tracks.get("items") or [])[:20]]
    if track_ids:
        feats = _spotify_get("/audio-features", headers, {"ids": ",".join(track_ids)})
        for f in (feats.get("audio_features") or []):
            if f:
                energy_vals.append(f.get("energy", 0))
                valence_vals.append(f.get("valence", 0))
    return {
        "top_genres": [{"genre": g, "count": c} for g, c in genre_counts],
        "top_artists": [a["name"] for a in (top_artists.get("items") or [])[:10]],
        "avg_energy": round(sum(energy_vals) / len(energy_vals), 2) if energy_vals else 0,
        "avg_valence": round(sum(valence_vals) / len(valence_vals), 2) if valence_vals else 0,
        "taste_label": "High Energy" if (sum(energy_vals) / max(len(energy_vals), 1)) > 0.65 else "Chill Vibes" if (sum(energy_vals) / max(len(energy_vals), 1)) < 0.4 else "Balanced",
        "track_count": len(track_ids),
    }
