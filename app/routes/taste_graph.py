from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Track, ListenHistory
from app.auth import get_current_user
import os
import json as _json

router = APIRouter(prefix="/taste", tags=["taste graph"])

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


def _build_graph(user: User, db: Session) -> dict:
    try:
        import networkx as nx
    except ImportError:
        return {"nodes": [], "edges": [], "error": "networkx not installed"}

    G = nx.Graph()
    history = db.query(ListenHistory).filter(ListenHistory.user_id == user.id).limit(500).all()
    artist_tracks: dict[str, list[str]] = {}

    for h in history:
        track = db.query(Track).filter(Track.id == h.track_id).first()
        if not track:
            continue
        artist = getattr(track, 'artist', None) or 'Unknown'
        title = getattr(track, 'title', None) or getattr(track, 'name', None) or 'Unknown'
        genre = getattr(track, 'genre', None)

        G.add_node(f"artist:{artist}", type="artist", name=artist)
        G.add_node(f"track:{title}", type="track", name=title, artist=artist)
        if genre:
            G.add_node(f"genre:{genre}", type="genre", name=genre)
            G.add_edge(f"artist:{artist}", f"genre:{genre}", relation="plays_in")
            G.add_edge(f"track:{title}", f"genre:{genre}", relation="belongs_to")
        G.add_edge(f"artist:{artist}", f"track:{title}", relation="performed")
        artist_tracks.setdefault(artist, []).append(title)

    artists = list(artist_tracks.keys())
    for i in range(len(artists)):
        for j in range(i + 1, len(artists)):
            shared = len(set(artist_tracks[artists[i]]) & set(artist_tracks[artists[j]]))
            if shared > 0:
                G.add_edge(f"artist:{artists[i]}", f"artist:{artists[j]}", relation="co-listened", weight=shared)

    nodes = [{"id": n, **G.nodes[n]} for n in G.nodes]
    edges = [{"source": u, "target": v, **d} for u, v, d in G.edges(data=True)]
    return {"nodes": nodes, "edges": edges, "node_count": len(nodes), "edge_count": len(edges)}


@router.get("/graph")
async def get_taste_graph(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _build_graph(user, db)


@router.get("/query")
async def query_taste_graph(q: str = Query(..., min_length=2), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="OpenAI not configured")

    graph = _build_graph(user, db)
    artists = [n["name"] for n in graph["nodes"] if n.get("type") == "artist"]
    genres = [n["name"] for n in graph["nodes"] if n.get("type") == "genre"]

    try:
        from openai import OpenAI
        client = OpenAI(api_key=OPENAI_API_KEY)
        system = f"""You are a music taste analyst. User's artists: {artists[:50]}. Genres: {genres[:20]}.
Given a natural language query, return JSON: {{"matching_artists": [...], "reasoning": "...", "suggested_new": [3-5 artists NOT in graph]}}. Return ONLY JSON."""

        resp = client.chat.completions.create(model="gpt-4o", max_tokens=500, temperature=0.3,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": q}])
        text = resp.choices[0].message.content.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
        result = _json.loads(text)
        result["query"] = q
        result["graph_size"] = {"artists": len(artists), "genres": len(genres)}
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query failed: {str(e)}")
