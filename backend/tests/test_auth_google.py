import routers.auth as auth_router


async def test_google_creates_new_user(client, monkeypatch):
    monkeypatch.setattr(
        auth_router,
        "verify_google_id_token",
        lambda token: {"sub": "google-uid-1", "email": "ana@gmail.com", "name": "Ana Torres"},
    )

    response = await client.post("/api/auth/google", json={"id_token": "fake-token"})

    assert response.status_code == 200
    body = response.json()
    assert body["email"] == "ana@gmail.com"
    assert body["name"] == "Ana Torres"
    assert "kof_session" in response.cookies


async def test_google_links_existing_email_account(client, monkeypatch):
    await client.post(
        "/api/auth/register",
        json={
            "name": "Ana Torres",
            "email": "ana@gmail.com",
            "password": "supersecret123",
            "security_question": "¿Quién es la persona que peor te cae?",
            "security_answer": "Nadie",
        },
    )

    monkeypatch.setattr(
        auth_router,
        "verify_google_id_token",
        lambda token: {"sub": "google-uid-1", "email": "ana@gmail.com", "name": "Ana Torres"},
    )

    response = await client.post("/api/auth/google", json={"id_token": "fake-token"})

    assert response.status_code == 200
    assert response.json()["email"] == "ana@gmail.com"


async def test_google_invalid_token_is_rejected(client, monkeypatch):
    def _raise(token):
        raise ValueError("invalid token")

    monkeypatch.setattr(auth_router, "verify_google_id_token", _raise)

    response = await client.post("/api/auth/google", json={"id_token": "bad-token"})

    assert response.status_code == 401
