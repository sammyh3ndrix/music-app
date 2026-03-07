"""Database utility for raw SQL tables (events, notifications, etc.)

These tables currently use raw SQLite. When migrating to Postgres,
update get_raw_connection() to return a psycopg2 connection instead,
or migrate these tables to SQLAlchemy models.

Migration checklist:
- [ ] Replace sqlite3.connect() calls with get_raw_connection()
- [ ] Update CREATE TABLE statements for Postgres syntax (SERIAL vs AUTOINCREMENT)
- [ ] Replace ? parameter placeholders with %s for psycopg2
- [ ] Or better: migrate these tables to SQLAlchemy ORM models
"""
import os
import sqlite3

DB_PATH = os.getenv(
    "MUSICDB_PATH",
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "musicdb.sqlite3"),
)

# Set to True when using Postgres (future)
USE_POSTGRES = os.getenv("USE_POSTGRES", "").lower() in ("1", "true", "yes")


def get_raw_connection():
    """Get a raw database connection for non-ORM tables.

    Currently returns a sqlite3 connection.
    When migrating to Postgres, swap this to return a psycopg2 connection.
    """
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def is_sqlite() -> bool:
    return not USE_POSTGRES
