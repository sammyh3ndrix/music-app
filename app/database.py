from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from dotenv import load_dotenv
import os
import time

load_dotenv()

DEFAULT_DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "musicdb.sqlite3")
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH}")

_is_sqlite = "sqlite" in DATABASE_URL
_connect_args = {"check_same_thread": False} if _is_sqlite else {}
_engine_kwargs = {}
if not _is_sqlite:
    # Postgres connection pool settings
    _engine_kwargs = {"pool_size": 10, "max_overflow": 20, "pool_pre_ping": True}

engine = create_engine(DATABASE_URL, connect_args=_connect_args, **_engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Slow query timing (dev visibility for p95 bottlenecks)
@event.listens_for(engine, "before_cursor_execute")
def _before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    conn.info.setdefault("query_start_time", []).append(time.time())

@event.listens_for(engine, "after_cursor_execute")
def _after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    try:
        total = (time.time() - conn.info["query_start_time"].pop(-1)) * 1000.0
        if total > 120:
            sql = " ".join((statement or "").split())
            print(f"[DB] {total:.0f}ms :: {sql[:220]}")
    except Exception:
        pass


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

