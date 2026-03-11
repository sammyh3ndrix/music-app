from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
import os, httpx

from app.database import get_db
from app.models import User, Playlist
from app.auth import get_current_user

router = APIRouter(prefix="/youtube", tags=["youtube"])

@router.get('/search_preview')
async def search_preview(q: str = Query(...), limit: int = Query(5, ge=1, le=10)):
    key = os.getenv('YOUTUBE_API_KEY')
    if not key:
        raise HTTPException(status_code=500, detail='YOUTUBE_API_KEY missing')

    params = {
        'part': 'snippet',
        'q': q,
        'type': 'video',
        'maxResults': limit,
        'videoEmbeddable': 'true',
        'videoCategoryId': '10',
        'safeSearch': 'moderate',
        'key': key,
    }
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get('https://www.googleapis.com/youtube/v3/search', params=params)
    if r.status_code != 200:
        raise HTTPException(status_code=r.status_code, detail='YouTube API failed')
    items = r.json().get('items', [])
    out = []
    for it in items:
        vid = (it.get('id') or {}).get('videoId')
        sn = it.get('snippet') or {}
        if not vid:
            continue
        out.append({
            'video_id': vid,
            'title': sn.get('title'),
            'channel': sn.get('channelTitle'),
            'thumbnail': ((sn.get('thumbnails') or {}).get('medium') or {}).get('url'),
            'url': f'https://www.youtube.com/watch?v={vid}',
            'embed_url': f'https://www.youtube.com/embed/{vid}?autoplay=1&rel=0',
        })
    return {'items': out}


_yt_trending_cache: dict = {}  # {region: (timestamp, data)}

@router.get('/trending_music')
async def trending_music(region: str = Query('US'), limit: int = Query(10, ge=1, le=25)):
    import time as _t
    # Cache trending for 7 days (weekly rotation)
    cache_key = f"{region}:{limit}"
    if cache_key in _yt_trending_cache:
        cached_ts, cached_data = _yt_trending_cache[cache_key]
        if _t.time() - cached_ts < 7 * 24 * 3600:  # 7 days
            return cached_data

    key = os.getenv('YOUTUBE_API_KEY')
    if not key:
        raise HTTPException(status_code=500, detail='YOUTUBE_API_KEY missing')

    params = {
        'part': 'snippet,contentDetails,statistics',
        'chart': 'mostPopular',
        'videoCategoryId': '10',  # Music
        'regionCode': region,
        'maxResults': limit,
        'key': key,
    }
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get('https://www.googleapis.com/youtube/v3/videos', params=params)
    if r.status_code != 200:
        raise HTTPException(status_code=r.status_code, detail='YouTube trending API failed')

    items = r.json().get('items', [])
    out = []
    for it in items:
        vid = it.get('id')
        sn = it.get('snippet') or {}
        st = it.get('statistics') or {}
        if not vid:
            continue
        out.append({
            'video_id': vid,
            'title': sn.get('title'),
            'channel': sn.get('channelTitle'),
            'thumbnail': ((sn.get('thumbnails') or {}).get('high') or {}).get('url') or ((sn.get('thumbnails') or {}).get('medium') or {}).get('url'),
            'url': f'https://www.youtube.com/watch?v={vid}',
            'embed_url': f'https://www.youtube.com/embed/{vid}?autoplay=1&mute=1&rel=0&playsinline=1',
            'views': int(st.get('viewCount', 0) or 0),
            'likes': int(st.get('likeCount', 0) or 0),
        })
    result = {'items': out, 'region': region}
    # Cache for weekly rotation
    _yt_trending_cache[cache_key] = (_t.time(), result)
    return result


@router.get('/library/playlists')
async def youtube_library_playlists(user: User = Depends(get_current_user)):
    """Fetch the user's YouTube playlists."""
    access_token = user.youtube_access_token
    if not access_token:
        raise HTTPException(status_code=400, detail="YouTube not connected or missing access token")

    headers = {"Authorization": f"Bearer {access_token}"}
    params = {
        "part": "snippet,contentDetails",
        "mine": "true",
        "maxResults": 50,
    }

    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get("https://www.googleapis.com/youtube/v3/playlists", headers=headers, params=params)

    if r.status_code != 200:
        raise HTTPException(status_code=r.status_code, detail=f"YouTube API error ({r.status_code})")

    items = r.json().get("items", [])
    playlists = []
    for item in items:
        sn = item.get("snippet", {})
        cd = item.get("contentDetails", {})
        thumbs = sn.get("thumbnails", {})
        artwork_url = (thumbs.get("high") or thumbs.get("medium") or thumbs.get("default") or {}).get("url", "")
        playlists.append({
            "id": item.get("id", ""),
            "name": sn.get("title", ""),
            "track_count": cd.get("itemCount", 0),
            "artwork_url": artwork_url,
            "description": sn.get("description", ""),
        })

    return {"playlists": playlists}


@router.post('/export-playlist')
async def export_playlist_to_youtube(
    payload: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist_id = payload.get("playlist_id")
    if not playlist_id:
        raise HTTPException(status_code=422, detail="playlist_id is required")

    if not user.youtube_access_token:
        raise HTTPException(status_code=401, detail="YouTube not connected. Please connect YouTube first.")

    playlist = db.query(Playlist).filter(Playlist.id == playlist_id, Playlist.user_id == user.id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")

    items = sorted(playlist.items, key=lambda i: i.position)
    if not items:
        raise HTTPException(status_code=400, detail="Playlist has no tracks")

    yt_api_key = os.getenv('YOUTUBE_API_KEY')
    access_token = user.youtube_access_token
    auth_headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=20) as client:
        # Create YouTube playlist
        create_resp = await client.post(
            "https://www.googleapis.com/youtube/v3/playlists?part=snippet,status",
            headers=auth_headers,
            json={
                "snippet": {
                    "title": playlist.name,
                    "description": playlist.description or f"Exported from music app",
                },
                "status": {"privacyStatus": "private"},
            },
        )
        if create_resp.status_code != 200:
            detail = create_resp.json() if create_resp.status_code < 500 else "YouTube API error"
            raise HTTPException(status_code=create_resp.status_code, detail=f"Failed to create YouTube playlist: {detail}")

        yt_playlist = create_resp.json()
        yt_playlist_id = yt_playlist["id"]

        matched = 0
        failed = 0
        added_videos = []

        for item in items:
            title = item.title or ""
            artist = item.artist or ""
            query = f"{title} {artist}".strip()
            if not query:
                failed += 1
                continue

            # Search YouTube for the track
            search_params = {
                "part": "snippet",
                "q": query,
                "type": "video",
                "maxResults": 1,
                "videoCategoryId": "10",
                "key": yt_api_key,
            }
            search_resp = await client.get(
                "https://www.googleapis.com/youtube/v3/search",
                params=search_params,
            )
            if search_resp.status_code != 200:
                failed += 1
                continue

            search_items = search_resp.json().get("items", [])
            if not search_items:
                failed += 1
                continue

            video_id = (search_items[0].get("id") or {}).get("videoId")
            if not video_id:
                failed += 1
                continue

            # Add video to YouTube playlist
            add_resp = await client.post(
                "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
                headers=auth_headers,
                json={
                    "snippet": {
                        "playlistId": yt_playlist_id,
                        "resourceId": {
                            "kind": "youtube#video",
                            "videoId": video_id,
                        },
                    },
                },
            )
            if add_resp.status_code == 200:
                matched += 1
                added_videos.append({
                    "title": title,
                    "artist": artist,
                    "video_id": video_id,
                    "url": f"https://www.youtube.com/watch?v={video_id}",
                })
            else:
                failed += 1

    return {
        "youtube_playlist_id": yt_playlist_id,
        "youtube_playlist_url": f"https://www.youtube.com/playlist?list={yt_playlist_id}",
        "total_tracks": len(items),
        "matched": matched,
        "failed": failed,
        "videos": added_videos,
    }
