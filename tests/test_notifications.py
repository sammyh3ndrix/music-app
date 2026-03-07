"""Tests for notification endpoints."""


def test_list_notifications_empty(client, auth_headers):
    resp = client.get("/notifications", headers=auth_headers)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


def test_create_and_list_notification(client, auth_headers):
    # Create
    resp = client.post("/notifications", headers=auth_headers, json={
        "type": "info",
        "title": "Test notification",
        "message": "This is a test",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Test notification"
    assert data["read"] is False
    nid = data["id"]

    # List
    resp = client.get("/notifications", headers=auth_headers)
    assert resp.status_code == 200
    titles = [n["title"] for n in resp.json()]
    assert "Test notification" in titles

    # Unread count
    resp = client.get("/notifications/unread-count", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["count"] >= 1


def test_mark_read(client, auth_headers):
    resp = client.post("/notifications", headers=auth_headers, json={
        "title": "Read me", "message": "",
    })
    nid = resp.json()["id"]

    resp = client.patch(f"/notifications/{nid}/read", headers=auth_headers)
    assert resp.status_code == 200


def test_mark_all_read(client, auth_headers):
    client.post("/notifications", headers=auth_headers, json={"title": "N1"})
    client.post("/notifications", headers=auth_headers, json={"title": "N2"})

    resp = client.patch("/notifications/read-all", headers=auth_headers)
    assert resp.status_code == 200

    resp = client.get("/notifications/unread-count", headers=auth_headers)
    assert resp.json()["count"] == 0


def test_delete_notification(client, auth_headers):
    resp = client.post("/notifications", headers=auth_headers, json={"title": "Delete me"})
    nid = resp.json()["id"]

    resp = client.delete(f"/notifications/{nid}", headers=auth_headers)
    assert resp.status_code == 200
