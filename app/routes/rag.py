"""
RAG API Routes — Retrieval-Augmented Generation endpoints
"""

from fastapi import APIRouter, Depends, Query, Body
from app.auth import get_current_user
from app.models import User, Track, ListenHistory, Like
from app.database import get_db
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from datetime import datetime, timezone, timedelta

from app.services.rag_engine import (
    retrieve,
    query_with_context,
    ingest_document,
    ingest_batch,
    index_track_analysis,
    index_artist_profile,
    index_listening_session,
    index_user_taste_snapshot,
    index_genre_knowledge,
    get_store_stats,
)

import httpx
import os
import json

router = APIRouter(prefix="/rag", tags=["rag"])


# ── QUERY (main RAG endpoint) ──

@router.post("/query")
async def rag_query(
    body: dict = Body(...),
    user: User = Depends(get_current_user),
):
    """
    Main RAG endpoint — query with context retrieval.
    Body: { query, doc_types?, top_k?, model?, temperature?, system_prompt? }
    """
    user_query = body.get("query", "")
    if not user_query:
        return {"error": "query is required"}

    result = await query_with_context(
        user_query=user_query,
        system_prompt=body.get("system_prompt", "You are a music expert assistant. Use the retrieved context to give personalized, knowledgeable responses about music, artists, genres, and the user's listening patterns."),
        doc_types=body.get("doc_types"),
        top_k=body.get("top_k", 8),
        model=body.get("model", "gpt-4o-mini"),
        temperature=body.get("temperature", 0.7),
    )
    return result


# ── SEARCH (retrieval only, no generation) ──

@router.get("/search")
async def rag_search(
    q: str = Query(..., min_length=1),
    top_k: int = Query(10, ge=1, le=50),
    doc_types: str = Query("", description="Comma-separated doc types to filter"),
    min_score: float = Query(0.25, ge=0, le=1),
    user: User = Depends(get_current_user),
):
    """Search the RAG store without generation."""
    types = [t.strip() for t in doc_types.split(",") if t.strip()] or None
    results = await retrieve(q, top_k=top_k, doc_types=types, min_score=min_score)
    return {"results": results, "count": len(results), "query": q}


# ── INGEST ──

@router.post("/ingest")
async def rag_ingest(
    body: dict = Body(...),
    user: User = Depends(get_current_user),
):
    """
    Ingest a document into the RAG store.
    Body: { doc_type, title, content, metadata? }
    """
    doc_type = body.get("doc_type", "")
    title = body.get("title", "")
    content = body.get("content", "")

    if not doc_type or not title or not content:
        return {"error": "doc_type, title, and content are required"}

    doc_id = await ingest_document(doc_type, title, content, body.get("metadata"))
    return {"id": doc_id, "status": "ingested"}


# ── AUTO-INDEX: index from existing app data ──

@router.post("/index/sync")
async def rag_index_sync(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Auto-index data from the app's existing database:
    - Listening history
    - Liked tracks
    - User taste profile (from Spotify)
    """
    import traceback
    indexed = {"listen_history": 0, "liked_tracks": 0, "taste_profile": 0, "artists": 0, "errors": []}

    # 1. Index listening history (last 30 days, grouped by day)
    try:
        now = datetime.now(timezone.utc)
        month_ago = now - timedelta(days=30)

        daily_sessions = db.query(
            func.date(ListenHistory.listened_at).label("day"),
            func.count(ListenHistory.id).label("count"),
        ).filter(
            ListenHistory.user_id == user.id,
            ListenHistory.listened_at >= month_ago,
        ).group_by(func.date(ListenHistory.listened_at)).all()

        for day_row in daily_sessions:
            day = day_row.day
            tracks_that_day = db.query(
                Track.title, Track.artist, Track.genre
            ).join(ListenHistory, Track.id == ListenHistory.track_id).filter(
                ListenHistory.user_id == user.id,
                func.date(ListenHistory.listened_at) == day,
            ).all()

            if tracks_that_day:
                track_dicts = [{"title": t.title, "artist": t.artist, "genres": [t.genre] if t.genre else []} for t in tracks_that_day]
                await index_listening_session(track_dicts, session_label=str(day))
                indexed["listen_history"] += 1
    except Exception as e:
        indexed["errors"].append(f"Listen history: {str(e)}")
        print(f"[RAG] Listen history sync error: {e}")

    # 2. Index liked tracks as a taste signal
    try:
        liked = db.query(Track).join(Like, Track.id == Like.track_id).filter(Like.user_id == user.id).all()
        if liked:
            parts = [f"User's liked tracks ({len(liked)} total):"]
            artists = set()
            genres = set()
            for t in liked:
                parts.append(f"- {t.title} by {t.artist}")
                if t.artist:
                    artists.add(t.artist)
                if t.genre:
                    genres.add(t.genre)

            await ingest_document(
                "user_taste",
                f"Liked tracks ({len(liked)})",
                "\n".join(parts),
                {"track_count": len(liked), "artists": list(artists)[:30], "genres": list(genres)[:20]},
            )
            indexed["liked_tracks"] = len(liked)
    except Exception as e:
        indexed["errors"].append(f"Liked tracks: {str(e)}")
        print(f"[RAG] Liked tracks sync error: {e}")

    # 3. Index from Spotify top artists (if OAuth connected)
    try:
        from app.routes.spotify import get_spotify_headers
        headers = get_spotify_headers(user, db)

        # Top artists
        resp = httpx.get("https://api.spotify.com/v1/me/top/artists?limit=50&time_range=medium_term", headers=headers)
        if resp.status_code == 200:
            artists_data = resp.json().get("items", [])
            all_genres = []
            all_artist_names = []

            docs = []
            for a in artists_data:
                name = a.get("name", "")
                genres = a.get("genres", [])
                pop = a.get("popularity", 0)
                followers = a.get("followers", {}).get("total", 0)
                all_genres.extend(genres)
                all_artist_names.append(name)

                docs.append({
                    "doc_type": "artist_profile",
                    "title": name,
                    "content": f"Artist: {name}\nGenres: {', '.join(genres)}\nPopularity: {pop}/100\nFollowers: {followers:,}",
                    "metadata": {"spotify_id": a.get("id"), "genres": genres, "popularity": pop},
                })

            if docs:
                await ingest_batch(docs)
                indexed["artists"] = len(docs)

            # Taste snapshot
            if all_artist_names:
                from collections import Counter
                genre_counts = Counter(all_genres)
                top_genres = [g for g, _ in genre_counts.most_common(15)]
                taste_label = ", ".join(top_genres[:5]) if top_genres else "eclectic"
                await index_user_taste_snapshot(top_genres, all_artist_names[:20], taste_label)
                indexed["taste_profile"] = 1

    except Exception as e:
        indexed["errors"].append(f"Spotify: {str(e)}")
        print(f"[RAG] Spotify sync error: {e}")
        traceback.print_exc()

    return {"status": "synced", "indexed": indexed}


# ── SEED GENRE KNOWLEDGE ──

@router.post("/index/genres")
async def rag_index_genres(user: User = Depends(get_current_user)):
    """Seed the knowledge base with genre descriptions."""
    genres = {
        "trap": {
            "desc": "Trap is a subgenre of hip hop originating from the Southern US in the early 2000s. Characterized by aggressive 808 bass, hi-hat rolls, dark synths, and lyrics about street life. Key elements: 808 kick drums, rapid hi-hats, layered synths, dark atmospheric pads.",
            "related": ["drill", "rage rap", "melodic rap", "southern hip hop", "cloud rap"],
            "artists": ["Future", "Young Thug", "Gucci Mane", "Migos", "Metro Boomin", "21 Savage"],
        },
        "drill": {
            "desc": "Drill music originated in Chicago around 2010-2012, later evolving into UK drill and Brooklyn drill. Features dark, menacing beats with sliding 808s, sparse melodies, and aggressive delivery. UK drill added distinctive sliding bass and faster flows.",
            "related": ["trap", "grime", "chicago rap", "brooklyn drill", "uk drill"],
            "artists": ["Chief Keef", "Pop Smoke", "Fivio Foreign", "Lil Durk", "Central Cee", "Headie One"],
        },
        "rage rap": {
            "desc": "Rage rap emerged around 2020-2021, characterized by distorted synths, aggressive 808 patterns, high-energy beats, and intense vocal delivery. Often features pitched-up vocal chops and maximalist production.",
            "related": ["trap", "hyperpop", "plugg", "experimental hip hop"],
            "artists": ["Playboi Carti", "Ken Carson", "Yeat", "Destroy Lonely", "Trippie Redd"],
        },
        "melodic rap": {
            "desc": "Melodic rap blends traditional rap with singing and melodic hooks. Artists use Auto-Tune and vocal effects to create catchy, emotional tracks that bridge hip-hop and pop/R&B.",
            "related": ["pop rap", "emo rap", "trap", "r&b"],
            "artists": ["Juice WRLD", "Lil Uzi Vert", "Lil Baby", "Gunna", "Don Toliver", "Polo G"],
        },
        "r&b": {
            "desc": "R&B (Rhythm and Blues) combines soulful vocals with elements of pop, funk, hip-hop, and electronic music. Modern R&B often features ethereal production, layered harmonies, and introspective lyrics.",
            "related": ["neo soul", "alternative r&b", "soul", "funk", "pop"],
            "artists": ["Frank Ocean", "SZA", "Daniel Caesar", "Summer Walker", "The Weeknd", "Bryson Tiller"],
        },
        "hyperpop": {
            "desc": "Hyperpop is an experimental genre that exaggerates pop music conventions with heavy distortion, pitch-shifted vocals, glitchy production, and maximalist arrangements. Emerged from online music communities.",
            "related": ["glitchcore", "digicore", "bubblegum bass", "experimental pop"],
            "artists": ["100 gecs", "charli xcx", "SOPHIE", "AG Cook", "Bladee"],
        },
        "afrobeats": {
            "desc": "Afrobeats is a broad term for contemporary West African popular music, blending traditional African rhythms with global pop, R&B, and electronic influences. Features infectious percussion, log drum patterns, and danceable grooves.",
            "related": ["afropop", "amapiano", "dancehall", "afro dancehall"],
            "artists": ["Burna Boy", "Wizkid", "Davido", "Tems", "Rema", "Asake"],
        },
        "amapiano": {
            "desc": "Amapiano is a South African music genre that emerged in the mid-2010s. It combines deep house, jazz, and lounge music with wide basslines, airy pads, and percussive log drums. Known for its laid-back, groovy feel.",
            "related": ["afrobeats", "deep house", "gqom", "south african house"],
            "artists": ["Kabza De Small", "DJ Maphorisa", "Focalistic", "Uncle Waffles"],
        },
        "plugg": {
            "desc": "Plugg is a subgenre of trap characterized by melodic, video-game-inspired beats with bright synths, bouncy 808s, and a playful aesthetic. Originated from producers in the SoundCloud era.",
            "related": ["trap", "rage rap", "cloud rap", "soundcloud rap"],
            "artists": ["Playboi Carti", "Lil Yachty", "Thouxanbanfauni", "UnoTheActivist"],
        },
        "indie rock": {
            "desc": "Indie rock encompasses guitar-driven rock music produced independently from major labels. Features varied sounds from jangly guitars to shoegaze textures, with emphasis on authenticity and artistic expression.",
            "related": ["alternative rock", "indie pop", "post-punk revival", "shoegaze"],
            "artists": ["Arctic Monkeys", "Tame Impala", "Mac DeMarco", "The Strokes", "Radiohead"],
        },
        "emo rap": {
            "desc": "Emo rap blends hip-hop with emotional, confessional lyrics often addressing mental health, heartbreak, and substance abuse. Combines rap flows with emo/punk-inspired melodies and atmospheres.",
            "related": ["melodic rap", "soundcloud rap", "alternative hip hop", "pop punk"],
            "artists": ["Juice WRLD", "XXXTentacion", "Lil Peep", "Trippie Redd", "iann dior"],
        },
        "jersey club": {
            "desc": "Jersey club is a high-energy dance music genre from Newark, NJ. Features chopped vocal samples, rapid-fire kicks, bed-squeaking sounds, and tempos around 130-140 BPM. Designed for club dancing.",
            "related": ["baltimore club", "footwork", "house", "baile funk"],
            "artists": ["DJ Smallz 732", "Cookiee Kawaii", "Club Danger", "Uniiqu3"],
        },
    }

    count = 0
    for genre, info in genres.items():
        await index_genre_knowledge(genre, info["desc"], info["related"], info["artists"])
        count += 1

    return {"status": "seeded", "genres_indexed": count}


# ── STATS ──

@router.get("/stats")
async def rag_stats(user: User = Depends(get_current_user)):
    """Get RAG store statistics."""
    return get_store_stats()


# ── ASK (enhanced search mode with RAG) ──

@router.post("/ask")
async def rag_ask(
    body: dict = Body(...),
    user: User = Depends(get_current_user),
):
    """
    Enhanced 'Ask' mode — answers music questions with RAG context.
    Designed for the search page's Ask tab.
    Body: { question, context? }
    """
    question = body.get("question", "")
    extra_context = body.get("context", "")

    if not question:
        return {"error": "question is required"}

    system = """You are a music expert embedded in a music discovery platform. You have access to the user's listening history, liked tracks, taste profile, and a knowledge base of genre information and track analyses.

Answer questions conversationally and knowledgeably. Reference specific artists, tracks, and genres from the context when relevant. Keep responses concise but insightful.

If the user asks about their taste or recommendations, use the retrieved context about their listening patterns. If they ask about music theory or genres, use the genre knowledge base.

Format responses in clean markdown. Use bullet points for lists."""

    if extra_context:
        question = f"{question}\n\nAdditional context: {extra_context}"

    result = await query_with_context(
        user_query=question,
        system_prompt=system,
        top_k=10,
        model="gpt-4o-mini",
        temperature=0.7,
    )

    return {
        "answer": result["response"],
        "sources": result["sources"],
        "source_count": result["context_docs"],
    }


# ── DJ MODE with RAG ──

@router.post("/dj")
async def rag_dj(
    body: dict = Body(...),
    user: User = Depends(get_current_user),
):
    """
    RAG-enhanced DJ mode — generates track recommendations with deep context.
    Body: { vibe, count? }
    """
    vibe = body.get("vibe", "")
    count = body.get("count", 10)

    if not vibe:
        return {"error": "vibe description is required"}

    system = f"""You are an expert DJ with encyclopedic music knowledge. The user described a vibe/mood. Based on their listening history and taste profile from the context, recommend exactly {count} specific tracks.

For each track, provide:
1. Track title
2. Artist name
3. Why it fits the vibe (1 sentence)

Format as a JSON array: [{{"title": "...", "artist": "...", "reason": "..."}}]

Be specific — use real track names. Prioritize tracks that match both the vibe AND the user's demonstrated taste from the context. Mix well-known tracks with deeper cuts."""

    result = await query_with_context(
        user_query=f"Create a mix for this vibe: {vibe}",
        system_prompt=system,
        doc_types=["user_taste", "listen_history", "genre_knowledge", "track_analysis"],
        top_k=12,
        model="gpt-4o-mini",
        temperature=0.8,
    )

    # Try to parse JSON from the response
    tracks = []
    try:
        resp_text = result["response"]
        # Find JSON array in response
        start = resp_text.find("[")
        end = resp_text.rfind("]") + 1
        if start >= 0 and end > start:
            tracks = json.loads(resp_text[start:end])
    except Exception:
        pass

    return {
        "tracks": tracks,
        "raw_response": result["response"],
        "sources_used": result["context_docs"],
        "vibe": vibe,
    }
