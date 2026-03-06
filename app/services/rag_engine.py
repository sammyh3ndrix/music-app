"""
RAG Engine v1 — Retrieval-Augmented Generation for Music Platform
Uses SQLite for storage + OpenAI embeddings + cosine similarity for vector search.
No external vector DB dependency.
"""

import os
import json
import sqlite3
import hashlib
import time
import asyncio
import numpy as np
from typing import Optional
from datetime import datetime, timezone

import httpx

# ── CONFIG ──
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIM = 1536
RAG_DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "rag_store.sqlite3")

# ── DATABASE SETUP ──
_db_initialized = False


def _get_db() -> sqlite3.Connection:
    global _db_initialized
    conn = sqlite3.connect(RAG_DB_PATH)
    conn.row_factory = sqlite3.Row
    if not _db_initialized:
        _init_db(conn)
        _db_initialized = True
    return conn


def _init_db(conn: sqlite3.Connection):
    """Create tables for document storage + embeddings."""
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS rag_documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            doc_type TEXT NOT NULL,          -- 'track_analysis', 'artist_profile', 'listen_history', 'user_taste', 'genre_knowledge', 'album_review'
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            metadata TEXT DEFAULT '{}',       -- JSON blob for extra fields
            content_hash TEXT UNIQUE,         -- dedup key
            embedding BLOB,                  -- numpy float32 array as bytes
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_rag_doc_type ON rag_documents(doc_type);
        CREATE INDEX IF NOT EXISTS idx_rag_doc_hash ON rag_documents(content_hash);

        -- FTS5 for fast text search (fallback when embeddings unavailable)
        CREATE VIRTUAL TABLE IF NOT EXISTS rag_fts USING fts5(
            title, content, doc_type,
            content=rag_documents,
            content_rowid=id
        );

        -- Triggers to keep FTS in sync
        CREATE TRIGGER IF NOT EXISTS rag_fts_insert AFTER INSERT ON rag_documents BEGIN
            INSERT INTO rag_fts(rowid, title, content, doc_type) VALUES (new.id, new.title, new.content, new.doc_type);
        END;
        CREATE TRIGGER IF NOT EXISTS rag_fts_delete BEFORE DELETE ON rag_documents BEGIN
            DELETE FROM rag_fts WHERE rowid = old.id;
        END;
        CREATE TRIGGER IF NOT EXISTS rag_fts_update AFTER UPDATE ON rag_documents BEGIN
            DELETE FROM rag_fts WHERE rowid = old.id;
            INSERT INTO rag_fts(rowid, title, content, doc_type) VALUES (new.id, new.title, new.content, new.doc_type);
        END;
    """)
    conn.commit()


# ── EMBEDDING ──

async def _get_embedding(text: str) -> Optional[list[float]]:
    """Get embedding vector from OpenAI."""
    if not OPENAI_API_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                "https://api.openai.com/v1/embeddings",
                headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
                json={"model": EMBEDDING_MODEL, "input": text[:8000]},  # trim to token limit
            )
            if resp.status_code == 200:
                data = resp.json()
                return data["data"][0]["embedding"]
    except Exception as e:
        print(f"[RAG] Embedding error: {e}")
    return None


async def _get_embeddings_batch(texts: list[str]) -> list[Optional[list[float]]]:
    """Batch embedding for efficiency."""
    if not OPENAI_API_KEY or not texts:
        return [None] * len(texts)
    try:
        # OpenAI supports batch embeddings
        trimmed = [t[:8000] for t in texts]
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.openai.com/v1/embeddings",
                headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
                json={"model": EMBEDDING_MODEL, "input": trimmed},
            )
            if resp.status_code == 200:
                data = resp.json()
                results: list[Optional[list[float]]] = [None] * len(texts)
                for item in data["data"]:
                    results[item["index"]] = item["embedding"]
                return results
    except Exception as e:
        print(f"[RAG] Batch embedding error: {e}")
    return [None] * len(texts)


def _embedding_to_bytes(embedding: list[float]) -> bytes:
    return np.array(embedding, dtype=np.float32).tobytes()


def _bytes_to_embedding(data: bytes) -> np.ndarray:
    return np.frombuffer(data, dtype=np.float32)


def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    dot = np.dot(a, b)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(dot / (norm_a * norm_b))


# ── DOCUMENT INGESTION ──

async def ingest_document(
    doc_type: str,
    title: str,
    content: str,
    metadata: dict | None = None,
    skip_embedding: bool = False,
) -> int:
    """Ingest a document into the RAG store. Returns doc ID."""
    content_hash = hashlib.sha256(f"{doc_type}:{title}:{content[:500]}".encode()).hexdigest()

    db = _get_db()

    # Check for existing (dedup)
    existing = db.execute("SELECT id FROM rag_documents WHERE content_hash = ?", (content_hash,)).fetchone()
    if existing:
        db.close()
        return existing["id"]

    # Get embedding
    embedding_bytes = None
    if not skip_embedding:
        emb = await _get_embedding(f"{title}\n{content[:2000]}")
        if emb:
            embedding_bytes = _embedding_to_bytes(emb)

    meta_json = json.dumps(metadata or {})
    cursor = db.execute(
        "INSERT INTO rag_documents (doc_type, title, content, metadata, content_hash, embedding) VALUES (?, ?, ?, ?, ?, ?)",
        (doc_type, title, content, meta_json, content_hash, embedding_bytes),
    )
    db.commit()
    doc_id = cursor.lastrowid
    db.close()
    return doc_id


async def ingest_batch(documents: list[dict]) -> list[int]:
    """Batch ingest multiple documents efficiently."""
    if not documents:
        return []

    db = _get_db()
    ids = []

    # Prepare texts for batch embedding
    texts_to_embed = []
    hashes = []
    new_docs = []

    for doc in documents:
        content_hash = hashlib.sha256(
            f"{doc['doc_type']}:{doc['title']}:{doc['content'][:500]}".encode()
        ).hexdigest()

        existing = db.execute("SELECT id FROM rag_documents WHERE content_hash = ?", (content_hash,)).fetchone()
        if existing:
            ids.append(existing["id"])
            continue

        hashes.append(content_hash)
        texts_to_embed.append(f"{doc['title']}\n{doc['content'][:2000]}")
        new_docs.append(doc)

    # Batch embed
    embeddings = await _get_embeddings_batch(texts_to_embed) if texts_to_embed else []

    for i, doc in enumerate(new_docs):
        emb_bytes = _embedding_to_bytes(embeddings[i]) if embeddings[i] else None
        cursor = db.execute(
            "INSERT INTO rag_documents (doc_type, title, content, metadata, content_hash, embedding) VALUES (?, ?, ?, ?, ?, ?)",
            (doc["doc_type"], doc["title"], doc["content"], json.dumps(doc.get("metadata", {})), hashes[i], emb_bytes),
        )
        ids.append(cursor.lastrowid)

    db.commit()
    db.close()
    return ids


# ── RETRIEVAL ──

async def retrieve(
    query: str,
    top_k: int = 10,
    doc_types: list[str] | None = None,
    min_score: float = 0.3,
) -> list[dict]:
    """
    Retrieve relevant documents using hybrid search:
    1. Vector similarity (if embeddings available)
    2. FTS5 text search (fallback/supplement)
    Merges and re-ranks results.
    """
    db = _get_db()
    results = []

    # ── Vector search ──
    query_emb = await _get_embedding(query)

    if query_emb is not None:
        query_vec = np.array(query_emb, dtype=np.float32)

        # Fetch all docs with embeddings (for small-medium DBs this is fine)
        type_filter = ""
        params: list = []
        if doc_types:
            placeholders = ",".join("?" for _ in doc_types)
            type_filter = f"AND doc_type IN ({placeholders})"
            params = list(doc_types)

        rows = db.execute(
            f"SELECT id, doc_type, title, content, metadata, embedding FROM rag_documents WHERE embedding IS NOT NULL {type_filter}",
            params,
        ).fetchall()

        for row in rows:
            doc_vec = _bytes_to_embedding(row["embedding"])
            score = _cosine_similarity(query_vec, doc_vec)
            if score >= min_score:
                results.append({
                    "id": row["id"],
                    "doc_type": row["doc_type"],
                    "title": row["title"],
                    "content": row["content"],
                    "metadata": json.loads(row["metadata"] or "{}"),
                    "score": round(score, 4),
                    "source": "vector",
                })

    # ── FTS search ──
    try:
        # Quote each term to prevent FTS5 from interpreting words like
        # "context" or "content" as column names, which causes
        # "no such column" errors.
        terms = [f'"{w}"' for w in query.split()[:10] if w.strip()]
        fts_query = " OR ".join(terms) if terms else '""'
        type_clause = ""
        fts_params: list = [fts_query]
        if doc_types:
            type_clause = " AND doc_type IN (" + ",".join("?" for _ in doc_types) + ")"
            fts_params.extend(doc_types)

        fts_rows = db.execute(
            f"""SELECT rowid, doc_type, title, content, rank
                FROM rag_fts WHERE rag_fts MATCH ? {type_clause}
                ORDER BY rank LIMIT ?""",
            fts_params + [top_k * 2],
        ).fetchall()

        existing_ids = {r["id"] for r in results}
        for row in fts_rows:
            if row["rowid"] in existing_ids:
                # Boost score for docs found by both methods
                for r in results:
                    if r["id"] == row["rowid"]:
                        r["score"] = min(1.0, r["score"] + 0.1)
                        r["source"] = "hybrid"
                continue

            # Normalize FTS rank to 0-1 score
            fts_score = min(1.0, max(0.0, 1.0 + row["rank"] / 10))  # rank is negative, closer to 0 = better
            if fts_score >= min_score:
                # Fetch full doc from main table
                full = db.execute("SELECT metadata FROM rag_documents WHERE id = ?", (row["rowid"],)).fetchone()
                results.append({
                    "id": row["rowid"],
                    "doc_type": row["doc_type"],
                    "title": row["title"],
                    "content": row["content"],
                    "metadata": json.loads(full["metadata"] or "{}") if full else {},
                    "score": round(fts_score, 4),
                    "source": "fts",
                })
    except Exception as e:
        print(f"[RAG] FTS error: {e}")

    db.close()

    # Sort by score, return top_k
    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:top_k]


# ── GENERATION (RAG pipeline) ──

async def query_with_context(
    user_query: str,
    system_prompt: str = "",
    doc_types: list[str] | None = None,
    top_k: int = 8,
    model: str = "gpt-4o-mini",
    max_context_chars: int = 12000,
    temperature: float = 0.7,
) -> dict:
    """
    Full RAG pipeline:
    1. Retrieve relevant documents
    2. Build context-augmented prompt
    3. Generate response via LLM
    """
    # Step 1: Retrieve
    retrieved = await retrieve(user_query, top_k=top_k, doc_types=doc_types)

    # Step 2: Build context
    context_parts = []
    chars_used = 0
    for doc in retrieved:
        chunk = f"[{doc['doc_type']}] {doc['title']}\n{doc['content']}"
        if chars_used + len(chunk) > max_context_chars:
            # Trim this chunk to fit
            remaining = max_context_chars - chars_used
            if remaining > 200:
                chunk = chunk[:remaining] + "..."
            else:
                break
        context_parts.append(chunk)
        chars_used += len(chunk)

    context_block = "\n\n---\n\n".join(context_parts)

    # Step 3: Build messages
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})

    augmented_prompt = f"""Use the following retrieved context to inform your response. 
If the context doesn't contain relevant information, use your general knowledge but mention that.

=== RETRIEVED CONTEXT ===
{context_block if context_block else "(No relevant context found in the knowledge base)"}
=== END CONTEXT ===

User Query: {user_query}"""

    messages.append({"role": "user", "content": augmented_prompt})

    # Step 4: Generate
    response_text = ""
    try:
        # Try Anthropic first (user has Claude key)
        anthropic_key = os.getenv("ANTHROPIC_API_KEY", "")
        if anthropic_key and "claude" in model.lower():
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": anthropic_key,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_tokens": 2048,
                        "system": system_prompt or "You are a music expert assistant with deep knowledge of genres, artists, production techniques, and music history.",
                        "messages": [{"role": "user", "content": augmented_prompt}],
                        "temperature": temperature,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    response_text = data.get("content", [{}])[0].get("text", "")
        
        # Fallback to OpenAI
        if not response_text and OPENAI_API_KEY:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
                    json={
                        "model": model if "gpt" in model.lower() else "gpt-4o-mini",
                        "messages": messages,
                        "temperature": temperature,
                        "max_tokens": 2048,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    response_text = data["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"[RAG] Generation error: {e}")
        response_text = f"Error generating response: {str(e)}"

    return {
        "response": response_text,
        "sources": [{"id": d["id"], "title": d["title"], "doc_type": d["doc_type"], "score": d["score"], "source": d["source"]} for d in retrieved],
        "context_docs": len(retrieved),
        "model": model,
    }


# ── INDEXING HELPERS (for music-specific content) ──

async def index_track_analysis(
    track_title: str,
    artist: str,
    analysis: dict,
    spotify_id: str = "",
):
    """Index a completed track analysis into the RAG store."""
    sections = analysis.get("sections", {})

    # Build rich text content from analysis sections
    parts = [f"Track: {track_title} by {artist}"]
    if spotify_id:
        parts.append(f"Spotify ID: {spotify_id}")

    for section_name, section_data in sections.items():
        if isinstance(section_data, dict):
            data = section_data.get("data", section_data)
            summary = section_data.get("summary", "")
            if summary:
                parts.append(f"{section_name}: {summary}")
            elif isinstance(data, dict):
                for k, v in data.items():
                    if v and not isinstance(v, (list, dict)):
                        parts.append(f"{k}: {v}")

    # Add audio features
    features = analysis.get("features", {})
    if features:
        feat_parts = []
        for k in ["energy", "valence", "danceability", "acousticness", "tempo", "key", "loudness"]:
            if k in features and features[k] is not None:
                feat_parts.append(f"{k}={features[k]}")
        if feat_parts:
            parts.append(f"Audio features: {', '.join(feat_parts)}")

    content = "\n".join(parts)
    metadata = {
        "artist": artist,
        "spotify_id": spotify_id,
        "energy": features.get("energy"),
        "valence": features.get("valence"),
        "danceability": features.get("danceability"),
        "tempo": features.get("tempo"),
        "key": features.get("key"),
    }

    return await ingest_document("track_analysis", f"{track_title} — {artist}", content, metadata)


async def index_artist_profile(
    artist_name: str,
    genres: list[str],
    popularity: int,
    followers: int,
    bio: str = "",
    top_tracks: list[str] | None = None,
    spotify_id: str = "",
):
    """Index an artist profile."""
    parts = [f"Artist: {artist_name}"]
    if genres:
        parts.append(f"Genres: {', '.join(genres)}")
    parts.append(f"Popularity: {popularity}/100")
    parts.append(f"Followers: {followers:,}")
    if bio:
        parts.append(f"Bio: {bio}")
    if top_tracks:
        parts.append(f"Top tracks: {', '.join(top_tracks[:10])}")

    content = "\n".join(parts)
    metadata = {"spotify_id": spotify_id, "genres": genres, "popularity": popularity, "followers": followers}

    return await ingest_document("artist_profile", artist_name, content, metadata)


async def index_listening_session(
    tracks: list[dict],
    session_label: str = "",
):
    """Index a batch of listened tracks as a session."""
    if not tracks:
        return None

    label = session_label or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    parts = [f"Listening session: {label}", f"Tracks played: {len(tracks)}"]

    artists_seen = set()
    genres_seen = set()
    for t in tracks:
        parts.append(f"- {t.get('title', '?')} by {t.get('artist', '?')}")
        artists_seen.add(t.get("artist", ""))
        for g in t.get("genres", []):
            genres_seen.add(g)

    if artists_seen:
        parts.append(f"Artists: {', '.join(list(artists_seen)[:20])}")
    if genres_seen:
        parts.append(f"Genres covered: {', '.join(list(genres_seen)[:15])}")

    content = "\n".join(parts)
    metadata = {"track_count": len(tracks), "artists": list(artists_seen)[:20], "genres": list(genres_seen)[:15]}

    return await ingest_document("listen_history", f"Session: {label}", content, metadata)


async def index_user_taste_snapshot(
    top_genres: list[str],
    top_artists: list[str],
    taste_label: str = "",
    audio_profile: dict | None = None,
):
    """Index a snapshot of the user's current taste profile."""
    parts = [f"Taste snapshot: {datetime.now(timezone.utc).strftime('%Y-%m-%d')}"]
    if taste_label:
        parts.append(f"Taste: {taste_label}")
    if top_genres:
        parts.append(f"Top genres: {', '.join(top_genres[:15])}")
    if top_artists:
        parts.append(f"Top artists: {', '.join(top_artists[:20])}")
    if audio_profile:
        parts.append(f"Audio profile: {json.dumps(audio_profile)}")

    content = "\n".join(parts)
    metadata = {"genres": top_genres[:15], "artists": top_artists[:20], "taste_label": taste_label}

    return await ingest_document("user_taste", f"Taste: {taste_label or 'snapshot'}", content, metadata)


async def index_genre_knowledge(genre: str, description: str, related_genres: list[str] | None = None, key_artists: list[str] | None = None):
    """Index genre knowledge for better recommendations."""
    parts = [f"Genre: {genre}", description]
    if related_genres:
        parts.append(f"Related genres: {', '.join(related_genres)}")
    if key_artists:
        parts.append(f"Key artists: {', '.join(key_artists)}")

    content = "\n".join(parts)
    return await ingest_document("genre_knowledge", genre, content, {"related": related_genres or [], "artists": key_artists or []})


# ── STATS ──

def get_store_stats() -> dict:
    """Get statistics about the RAG store."""
    db = _get_db()
    total = db.execute("SELECT COUNT(*) as c FROM rag_documents").fetchone()["c"]
    by_type = dict(db.execute("SELECT doc_type, COUNT(*) as c FROM rag_documents GROUP BY doc_type").fetchall())
    with_embeddings = db.execute("SELECT COUNT(*) as c FROM rag_documents WHERE embedding IS NOT NULL").fetchone()["c"]
    db.close()
    return {
        "total_documents": total,
        "by_type": dict(by_type),
        "with_embeddings": with_embeddings,
        "embedding_coverage": round(with_embeddings / max(total, 1) * 100, 1),
        "db_path": RAG_DB_PATH,
    }
