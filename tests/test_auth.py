"""Tests for authentication endpoints."""
import pytest


def test_register(client):
    resp = client.post("/auth/register", json={
        "email": "new@example.com",
        "username": "newuser",
        "password": "SecurePass123!",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert "refresh_token" in data


def test_register_duplicate_email(client):
    # Register first
    client.post("/auth/register", json={
        "email": "dup@example.com", "username": "dupuser1", "password": "Pass123!",
    })
    # Try duplicate
    resp = client.post("/auth/register", json={
        "email": "dup@example.com", "username": "dupuser2", "password": "Pass123!",
    })
    assert resp.status_code == 400


def test_login(client):
    # Register
    client.post("/auth/register", json={
        "email": "login@example.com", "username": "loginuser", "password": "Pass123!",
    })
    # Login
    resp = client.post("/auth/login", json={
        "email": "login@example.com", "password": "Pass123!",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


def test_login_wrong_password(client):
    client.post("/auth/register", json={
        "email": "wrong@example.com", "username": "wronguser", "password": "Pass123!",
    })
    resp = client.post("/auth/login", json={
        "email": "wrong@example.com", "password": "WrongPass!",
    })
    assert resp.status_code == 401


def test_refresh_token(client):
    resp = client.post("/auth/register", json={
        "email": "refresh@example.com", "username": "refreshuser", "password": "Pass123!",
    })
    refresh_token = resp.json()["refresh_token"]

    resp2 = client.post("/auth/refresh", json={"refresh_token": refresh_token})
    assert resp2.status_code == 200
    assert "access_token" in resp2.json()


def test_me_endpoint(client, auth_headers):
    resp = client.get("/users/me", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["username"] == "testuser"
