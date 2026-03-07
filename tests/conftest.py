"""Shared test fixtures — in-memory SQLite database, test client, auth helpers."""
import os
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Set env before importing app modules
os.environ["DATABASE_URL"] = "sqlite:///./test_db.sqlite3"
os.environ["MUSICDB_PATH"] = "./test_musicdb.sqlite3"

from app.database import Base, get_db
from app.models import User
from app.auth import hash_password, create_access_token, create_refresh_token
from app.main import app
from fastapi.testclient import TestClient


TEST_ENGINE = create_engine("sqlite:///./test_db.sqlite3", connect_args={"check_same_thread": False})
TestSession = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


def override_get_db():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    Base.metadata.create_all(bind=TEST_ENGINE)
    yield
    Base.metadata.drop_all(bind=TEST_ENGINE)
    # Cleanup test db files
    for f in ["test_db.sqlite3", "test_musicdb.sqlite3"]:
        try:
            os.remove(f)
        except FileNotFoundError:
            pass


@pytest.fixture
def db():
    db = TestSession()
    yield db
    db.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def test_user(db):
    """Create a test user and return (user, token)."""
    user = db.query(User).filter(User.username == "testuser").first()
    if not user:
        user = User(
            email="test@example.com",
            username="testuser",
            hashed_password=hash_password("TestPass123!"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    token = create_access_token({"sub": str(user.id)})
    return user, token


@pytest.fixture
def auth_headers(test_user):
    _, token = test_user
    return {"Authorization": f"Bearer {token}"}
