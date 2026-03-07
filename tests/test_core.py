"""Tests for core endpoints — health check, root."""


def test_root(client):
    resp = client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["app"] == "Music Platform"
    assert "features" in data


def test_unauthenticated_protected_route(client):
    resp = client.get("/users/me")
    assert resp.status_code == 401


def test_invalid_token(client):
    resp = client.get("/users/me", headers={"Authorization": "Bearer invalid_token"})
    assert resp.status_code == 401
