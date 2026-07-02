async def _register(client):
    return await client.post(
        "/api/auth/register",
        json={
            "name": "Ana Torres",
            "email": "ana@example.com",
            "password": "supersecret123",
            "security_question": "¿Quién es la persona que peor te cae?",
            "security_answer": "Nadie",
        },
    )


async def test_me_returns_current_user_from_cookie(client):
    await _register(client)

    response = await client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json()["email"] == "ana@example.com"


async def test_me_without_cookie_is_unauthorized(client):
    response = await client.get("/api/auth/me")
    assert response.status_code == 401


async def test_logout_clears_cookie_and_me_then_fails(client):
    await _register(client)

    logout_response = await client.post("/api/auth/logout")
    assert logout_response.status_code == 204

    me_response = await client.get("/api/auth/me")
    assert me_response.status_code == 401
