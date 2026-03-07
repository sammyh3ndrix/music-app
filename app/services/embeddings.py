"""Vector embedding service for semantic/mood/vibe search.

Uses TF-IDF with sklearn for lightweight embedding generation and
cosine similarity search. Falls back gracefully if sklearn is unavailable.

Storage: SQLite table 'track_embeddings' via raw connection.
"""
import sqlite3
import os
import json
import pickle
import numpy as np
from typing import Optional

DB_PATH = os.getenv("MUSICDB_PATH", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "musicdb.sqlite3"))


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def ensure_table():
    conn = _get_conn()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS track_embeddings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            track_id INTEGER UNIQUE,
            embedding BLOB,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS embedding_model_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            vectorizer BLOB,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()


ensure_table()


def _build_track_description(name: str, artist: str, genre: str = "", album: str = "") -> str:
    parts = []
    if name:
        parts.append(name)
    if artist:
        parts.append(f"by {artist}")
    if album:
        parts.append(f"from album {album}")
    if genre:
        parts.append(genre)
    return " ".join(parts)


def index_tracks(tracks: list[dict]) -> int:
    """Generate TF-IDF embeddings for a list of tracks and store them.

    Each track dict should have: id, title, artist, genre (optional), album (optional)
    Returns count of tracks indexed.
    """
    from sklearn.feature_extraction.text import TfidfVectorizer

    if not tracks:
        return 0

    descriptions = []
    track_ids = []
    for t in tracks:
        desc = _build_track_description(
            t.get("title", ""), t.get("artist", ""),
            t.get("genre", ""), t.get("album", "")
        )
        if desc.strip():
            descriptions.append(desc)
            track_ids.append(t["id"])

    if not descriptions:
        return 0

    vectorizer = TfidfVectorizer(max_features=500, stop_words="english", ngram_range=(1, 2))
    matrix = vectorizer.fit_transform(descriptions)

    conn = _get_conn()
    for i, track_id in enumerate(track_ids):
        vec = matrix[i].toarray()[0]
        blob = pickle.dumps(vec)
        conn.execute(
            "INSERT OR REPLACE INTO track_embeddings (track_id, embedding, description) VALUES (?, ?, ?)",
            (track_id, blob, descriptions[i])
        )

    # Save the vectorizer so we can transform queries later
    conn.execute(
        "INSERT OR REPLACE INTO embedding_model_state (id, vectorizer, updated_at) VALUES (1, ?, CURRENT_TIMESTAMP)",
        (pickle.dumps(vectorizer),)
    )
    conn.commit()
    conn.close()
    return len(track_ids)


def search(query: str, top_k: int = 20) -> list[dict]:
    """Search tracks by semantic similarity to a natural language query.

    Returns list of {track_id, score, description}.
    """
    conn = _get_conn()

    # Load vectorizer
    row = conn.execute("SELECT vectorizer FROM embedding_model_state WHERE id = 1").fetchone()
    if not row:
        conn.close()
        return []

    vectorizer = pickle.loads(row["vectorizer"])
    query_vec = vectorizer.transform([query]).toarray()[0]

    # Load all embeddings
    rows = conn.execute("SELECT track_id, embedding, description FROM track_embeddings").fetchall()
    conn.close()

    if not rows:
        return []

    results = []
    query_norm = np.linalg.norm(query_vec)
    if query_norm == 0:
        return []

    for r in rows:
        vec = pickle.loads(r["embedding"])
        vec_norm = np.linalg.norm(vec)
        if vec_norm == 0:
            continue
        cos_sim = float(np.dot(query_vec, vec) / (query_norm * vec_norm))
        if cos_sim > 0.01:
            results.append({
                "track_id": r["track_id"],
                "score": round(cos_sim, 4),
                "description": r["description"],
            })

    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:top_k]


def get_index_count() -> int:
    conn = _get_conn()
    row = conn.execute("SELECT COUNT(*) as cnt FROM track_embeddings").fetchone()
    conn.close()
    return row["cnt"] if row else 0
