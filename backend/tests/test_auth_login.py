async def _register(client, email="ana@example.com", password="supersecret123"):
    return await client.post(
        "/api/auth/register",
        json={
            "name": "Ana Torres",
            "email": email,
            "password": password,
            "security_question": "¿Quién es la persona que peor te cae?",
            "security_answer": "Nadie",
        },
    )


async def test_login_with_correct_credentials(client):
    await _register(client)

    response = await client.post(
        "/api/auth/login", json={"email": "ana@example.com", "password": "supersecret123"}
    )

    assert response.status_code == 200
    assert response.json()["email"] == "ana@example.com"
    assert "kof_session" in response.cookies


async def test_login_with_wrong_password(client):
    await _register(client)

    response = await client.post(
        "/api/auth/login", json={"email": "ana@example.com", "password": "wrongpassword"}
    )

    assert response.status_code == 401


async def test_login_with_unknown_email(client):
    response = await client.post(
        "/api/auth/login", json={"email": "nadie@example.com", "password": "supersecret123"}
    )

    assert response.status_code == 401
