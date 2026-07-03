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


async def test_full_recovery_flow_resets_password(client):
    await _register(client)

    lookup = await client.post("/api/auth/forgot-password/lookup", json={"email": "ana@example.com"})
    assert lookup.status_code == 200
    assert lookup.json()["security_question"] == "¿Quién es la persona que peor te cae?"

    verify = await client.post(
        "/api/auth/forgot-password/verify",
        json={"email": "ana@example.com", "security_answer": "nadie"},
    )
    assert verify.status_code == 200
    reset_token = verify.json()["reset_token"]

    reset = await client.post(
        "/api/auth/forgot-password/reset",
        json={"reset_token": reset_token, "new_password": "newpassword123"},
    )
    assert reset.status_code == 204

    login = await client.post(
        "/api/auth/login", json={"email": "ana@example.com", "password": "newpassword123"}
    )
    assert login.status_code == 200


async def test_lookup_unknown_email_is_generic_404(client):
    response = await client.post(
        "/api/auth/forgot-password/lookup", json={"email": "nadie@example.com"}
    )
    assert response.status_code == 404


async def test_verify_wrong_answer_is_rejected(client):
    await _register(client)

    response = await client.post(
        "/api/auth/forgot-password/verify",
        json={"email": "ana@example.com", "security_answer": "respuesta incorrecta"},
    )
    assert response.status_code == 400


async def test_reset_with_invalid_token_is_rejected(client):
    response = await client.post(
        "/api/auth/forgot-password/reset",
        json={"reset_token": "not-a-real-token", "new_password": "newpassword123"},
    )
    assert response.status_code == 400


async def test_reset_rejects_a_session_token(client):
    register_response = await _register(client)
    assert register_response.status_code == 201
    session_cookie = client.cookies.get("kof_session")
    assert session_cookie is not None

    response = await client.post(
        "/api/auth/forgot-password/reset",
        json={"reset_token": session_cookie, "new_password": "newpassword123"},
    )
    assert response.status_code == 400
