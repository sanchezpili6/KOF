async def test_register_creates_user_and_sets_session_cookie(client):
    response = await client.post(
        "/api/auth/register",
        json={
            "name": "Ana Torres",
            "email": "ana@example.com",
            "password": "supersecret123",
            "security_question": "¿Quién es la persona que peor te cae?",
            "security_answer": "Nadie",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "ana@example.com"
    assert body["name"] == "Ana Torres"
    assert "password" not in body
    assert "kof_session" in response.cookies


async def test_register_rejects_duplicate_email(client):
    payload = {
        "name": "Ana Torres",
        "email": "ana@example.com",
        "password": "supersecret123",
        "security_question": "¿Quién es la persona que peor te cae?",
        "security_answer": "Nadie",
    }
    first = await client.post("/api/auth/register", json=payload)
    assert first.status_code == 201

    second = await client.post("/api/auth/register", json=payload)
    assert second.status_code == 409
