from fastapi import APIRouter, HTTPException, Query
import os, httpx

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
