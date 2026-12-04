import pytest

FOLDER = "https://drive.google.com/drive/folders/1AbC_d-9"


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


async def _patch(client, body):
    return await client.patch("/api/auth/me/preferences", json=body)


async def test_me_includes_drive_defaults(client):
    await _register(client)

    data = (await client.get("/api/auth/me")).json()

    assert data["drive_folder_url"] is None
    assert data["drive_tutorial_dismissed"] is False


async def test_save_folder_url(client):
    await _register(client)

    response = await _patch(client, {"drive_folder_url": FOLDER})

    assert response.status_code == 200
    assert (await client.get("/api/auth/me")).json()["drive_folder_url"] == FOLDER


@pytest.mark.parametrize(
    "link,stored",
    [
        ("https://drive.google.com/drive/folders/1AbC?usp=sharing", "https://drive.google.com/drive/folders/1AbC?usp=sharing"),
        ("https://drive.google.com/drive/u/1/folders/1AbC", "https://drive.google.com/drive/u/1/folders/1AbC"),
        ("  https://drive.google.com/drive/folders/1AbC  ", "https://drive.google.com/drive/folders/1AbC"),
    ],
)
async def test_accepts_real_world_links(client, link, stored):
    await _register(client)

    response = await _patch(client, {"drive_folder_url": link})

    assert response.status_code == 200
    assert (await client.get("/api/auth/me")).json()["drive_folder_url"] == stored


@pytest.mark.parametrize(
    "link",
    [
        "https://drive.google.com/file/d/1AbC/view",
        "https://example.com/folders/1AbC",
        "drive.google.com/drive/folders/1AbC",
    ],
)
async def test_rejects_non_folder_links(client, link):
    await _register(client)

    response = await _patch(client, {"drive_folder_url": link})

    assert response.status_code == 422
    assert "carpeta de Google Drive" in response.text


@pytest.mark.parametrize("empty", ["", None])
async def test_empty_or_null_clears_folder(client, empty):
    await _register(client)
    await _patch(client, {"drive_folder_url": FOLDER})

    response = await _patch(client, {"drive_folder_url": empty})

    assert response.status_code == 200
    assert (await client.get("/api/auth/me")).json()["drive_folder_url"] is None


async def test_dismiss_tutorial_keeps_folder(client):
    await _register(client)
    await _patch(client, {"drive_folder_url": FOLDER})

    response = await _patch(client, {"drive_tutorial_dismissed": True})

    assert response.status_code == 200
    data = (await client.get("/api/auth/me")).json()
    assert data["drive_folder_url"] == FOLDER
    assert data["drive_tutorial_dismissed"] is True


async def test_preferences_requires_session(client):
    response = await _patch(client, {"drive_tutorial_dismissed": True})
    assert response.status_code == 401
