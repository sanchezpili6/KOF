# Backend Auth API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the FastAPI backend for user registration (email + password + security question), login, Google sign-in, and password recovery, backed by a new PostgreSQL `users` table.

**Architecture:** A new `backend/routers/auth.py` router exposes `/api/auth/*` endpoints, backed by an async SQLAlchemy `User` model (`backend/models.py`) and a Postgres database added to `docker-compose.yml`. Sessions are JWTs in an httpOnly cookie. Passwords and security answers are hashed with Argon2. Google ID tokens are verified server-side with `google-auth`. Alembic manages schema migrations.

**Tech Stack:** FastAPI (existing), SQLAlchemy 2.0 (async, `asyncpg` driver in Postgres / `aiosqlite` in tests), Alembic, Argon2 (`argon2-cffi`), PyJWT, `google-auth`, pytest + pytest-asyncio + httpx (`AsyncClient`).

**Companion plan:** `docs/superpowers/plans/2026-07-02-auth-frontend-login-screen.md` implements the `Login.tsx` UI that calls these endpoints. That plan can proceed in parallel using the endpoint contracts below; it does not need this backend running to have its own tests pass (it mocks the API client).

## Global Constraints

- Full behavior spec: `docs/superpowers/specs/2026-07-02-registro-autenticacion-design.md` — read it if a task here is ambiguous.
- Backend working directory is `backend/` (see `Dockerfile.backend`'s `WORKDIR /app/backend`); all imports are flat (`from db import Base`, not `from backend.db import Base`). Run all commands below from inside `backend/`.
- All new endpoints live under `/api/auth` (router prefix `/auth`, mounted in `main.py` under the existing `/api` prefix, same pattern as `routers/diarios.py`).
- Session cookie name: `kof_session`. Reset-token TTL: 10 minutes. Session TTL: 7 days.
- Security questions (must match the frontend plan's list exactly, in this order):
  1. `¿Quién es la persona que peor te cae?`
  2. `¿Quién es la persona que mejor te cae?`
  3. `¿Qué canción le dedicarías a quien te cae mal?`
  4. `¿Qué canción le dedicarías a quien te cae bien?`
- Minimum password length: 8 characters.
- No rate limiting, email verification, or refresh tokens in this plan (explicitly out of scope per spec).

---

### Task 1: Config module, async DB engine, and User model

**Files:**
- Modify: `backend/requirements.txt`
- Create: `backend/pytest.ini`
- Create: `backend/config.py`
- Create: `backend/db.py`
- Create: `backend/models.py`
- Create: `backend/tests/conftest.py`
- Create: `backend/tests/test_models.py`

**Interfaces:**
- Produces: `config.DATABASE_URL: str`, `config.JWT_SECRET: str`, `config.GOOGLE_CLIENT_ID: str`, `config.IS_PRODUCTION: bool`; `db.Base` (declarative base), `db.engine`, `db.get_db() -> AsyncGenerator[AsyncSession, None]`; `models.User` (SQLAlchemy model with columns `id, email, name, password_hash, security_question, security_answer_hash, google_id, created_at`); test fixture `db_session` (fresh `AsyncSession` per test, tables created).

- [ ] **Step 1: Add new dependencies**

Append to `backend/requirements.txt`:

```
sqlalchemy==2.0.36
asyncpg==0.30.0
aiosqlite==0.20.0
alembic==1.14.0
argon2-cffi==23.1.0
pyjwt==2.10.1
google-auth==2.36.0
requests==2.32.3
email-validator==2.2.0
pytest==8.3.4
pytest-asyncio==0.25.0
```

Install them:

```bash
cd backend && pip install -r requirements.txt
```

- [ ] **Step 2: Configure pytest**

Create `backend/pytest.ini`:

```ini
[pytest]
asyncio_mode = auto
pythonpath = .
```

- [ ] **Step 3: Write `backend/config.py`**

```python
import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite+aiosqlite:///./kof.db")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret-change-me")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
IS_PRODUCTION = os.environ.get("ENV", "development") == "production"
```

- [ ] **Step 4: Write `backend/db.py`**

```python
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base

from config import DATABASE_URL

engine = create_async_engine(DATABASE_URL)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)
Base = declarative_base()


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
```

- [ ] **Step 5: Write `backend/models.py`**

```python
import uuid

from sqlalchemy import Column, DateTime, String
from sqlalchemy.sql import func

from db import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String, unique=True, nullable=False, index=True)
    name = Column(String, nullable=False)
    password_hash = Column(String, nullable=True)
    security_question = Column(String, nullable=True)
    security_answer_hash = Column(String, nullable=True)
    google_id = Column(String, unique=True, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
```

- [ ] **Step 6: Write the test database fixture**

Create `backend/tests/conftest.py`:

```python
import pytest_asyncio
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from db import Base


def make_test_engine():
    return create_async_engine(
        "sqlite+aiosqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )


@pytest_asyncio.fixture
async def db_session():
    engine = make_test_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as session:
        yield session

    await engine.dispose()
```

- [ ] **Step 7: Write the failing test**

Create `backend/tests/test_models.py`:

```python
from sqlalchemy import select

import models


async def test_create_and_query_user(db_session):
    user = models.User(
        email="ana@example.com",
        name="Ana Torres",
        password_hash="hashed",
        security_question="¿Quién es la persona que peor te cae?",
        security_answer_hash="hashed-answer",
    )
    db_session.add(user)
    await db_session.commit()

    result = await db_session.execute(
        select(models.User).where(models.User.email == "ana@example.com")
    )
    fetched = result.scalar_one()

    assert fetched.name == "Ana Torres"
    assert fetched.google_id is None
    assert fetched.id is not None
```

- [ ] **Step 8: Run the test to verify it fails**

Run: `cd backend && python -m pytest tests/test_models.py -v`
Expected: FAIL (import error, since `db.py`/`models.py` don't fully resolve until previous steps are saved — if steps above are already saved, this should instead PASS; if so, skip to Step 10). If it fails for an unrelated reason (e.g. import error in `config.py`), fix it before proceeding.

- [ ] **Step 9: N/A — implementation already written above**

- [ ] **Step 10: Run the test to verify it passes**

Run: `cd backend && python -m pytest tests/test_models.py -v`
Expected: `1 passed`

- [ ] **Step 11: Commit**

```bash
git add backend/requirements.txt backend/pytest.ini backend/config.py backend/db.py backend/models.py backend/tests/
git commit -m "feat(auth): add async DB engine and User model"
```

---

### Task 2: Alembic migrations

**Files:**
- Create: `backend/alembic.ini` (generated by `alembic init`)
- Create: `backend/alembic/env.py` (generated, then modified)
- Create: `backend/alembic/script.py.mako` (generated)
- Create: `backend/alembic/versions/<generated>_create_users_table.py` (generated)

**Interfaces:**
- Consumes: `db.Base`, `models.User` (Task 1)
- Produces: a working `alembic upgrade head` / `alembic downgrade base` cycle that creates/drops the `users` table.

- [ ] **Step 1: Initialize Alembic with the async template**

```bash
cd backend && alembic init -t async alembic
```

Expected: creates `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/script.py.mako`, `backend/alembic/README`, `backend/alembic/versions/`.

- [ ] **Step 2: Point Alembic at our models and DATABASE_URL**

In `backend/alembic/env.py`, find the line `config = context.config` near the top and add directly below it:

```python
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1]))

from config import DATABASE_URL
from db import Base
import models  # noqa: F401 - registers User with Base.metadata

config.set_main_option("sqlalchemy.url", DATABASE_URL)
```

Then find `target_metadata = None` further down and replace it with:

```python
target_metadata = Base.metadata
```

- [ ] **Step 3: Generate the initial migration**

```bash
cd backend && alembic revision --autogenerate -m "create users table"
```

Expected: a new file under `backend/alembic/versions/` whose `upgrade()` calls `op.create_table("users", ...)` with all seven columns from `models.User`, and whose `downgrade()` calls `op.drop_table("users")`. Open the generated file and confirm this — autogenerate occasionally misses server defaults; if `created_at`'s `server_default` isn't present in the generated `upgrade()`, add it back manually as `server_default=sa.text("now()")`.

- [ ] **Step 4: Verify the migration applies and rolls back cleanly**

```bash
cd backend
DATABASE_URL="sqlite+aiosqlite:///./test_migration.db" alembic upgrade head
DATABASE_URL="sqlite+aiosqlite:///./test_migration.db" alembic downgrade base
rm -f test_migration.db
```

Expected: both commands exit 0 with no errors/tracebacks.

- [ ] **Step 5: Commit**

```bash
git add backend/alembic.ini backend/alembic/
git commit -m "feat(auth): add Alembic migration for users table"
```

---

### Task 3: Password and security-answer hashing

**Files:**
- Create: `backend/auth/__init__.py`
- Create: `backend/auth/security.py`
- Create: `backend/tests/test_security.py`

**Interfaces:**
- Produces: `security.hash_password(password: str) -> str`, `security.verify_password(password: str, password_hash: str) -> bool`, `security.normalize_answer(answer: str) -> str`, `security.hash_security_answer(answer: str) -> str`, `security.verify_security_answer(answer: str, answer_hash: str) -> bool`

- [ ] **Step 1: Create the `auth` package**

Create `backend/auth/__init__.py` (empty file).

- [ ] **Step 2: Write the failing tests**

Create `backend/tests/test_security.py`:

```python
from auth import security


def test_password_hash_roundtrip():
    hashed = security.hash_password("supersecret123")
    assert hashed != "supersecret123"
    assert security.verify_password("supersecret123", hashed) is True
    assert security.verify_password("wrongpassword", hashed) is False


def test_security_answer_is_normalized_before_hashing():
    hashed = security.hash_security_answer("  Firulais ")
    assert security.verify_security_answer("firulais", hashed) is True
    assert security.verify_security_answer("FIRULAIS", hashed) is True
    assert security.verify_security_answer("otro nombre", hashed) is False
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_security.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'auth.security'`

- [ ] **Step 4: Write `backend/auth/security.py`**

```python
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def normalize_answer(answer: str) -> str:
    return answer.strip().lower()


def hash_security_answer(answer: str) -> str:
    return _hasher.hash(normalize_answer(answer))


def verify_security_answer(answer: str, answer_hash: str) -> bool:
    try:
        return _hasher.verify(answer_hash, normalize_answer(answer))
    except VerifyMismatchError:
        return False
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_security.py -v`
Expected: `2 passed`

- [ ] **Step 6: Commit**

```bash
git add backend/auth/__init__.py backend/auth/security.py backend/tests/test_security.py
git commit -m "feat(auth): add password and security-answer hashing"
```

---

### Task 4: JWT session and reset tokens

**Files:**
- Create: `backend/auth/jwt.py`
- Create: `backend/tests/test_jwt.py`

**Interfaces:**
- Consumes: `config.JWT_SECRET` (Task 1)
- Produces: `jwt_tokens.create_session_token(user_id: str) -> str`, `jwt_tokens.create_reset_token(user_id: str) -> str`, `jwt_tokens.decode_token(token: str, expected_type: str) -> str` (returns `user_id`, raises `jwt.PyJWTError` subclasses on failure), `jwt_tokens.SESSION_TOKEN_TYPE = "session"`, `jwt_tokens.RESET_TOKEN_TYPE = "reset"`, `jwt_tokens.SESSION_TOKEN_TTL_SECONDS`, `jwt_tokens.RESET_TOKEN_TTL_SECONDS`

Module is named `jwt.py` inside the `auth` package but imported as `auth.jwt`; internally it imports the third-party `jwt` package. To avoid a same-name shadowing import inside the module itself, the module aliases its own import as `pyjwt`.

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_jwt.py`:

```python
import time

import pytest

from auth import jwt as jwt_tokens


def test_session_token_roundtrip():
    token = jwt_tokens.create_session_token("user-123")
    user_id = jwt_tokens.decode_token(token, jwt_tokens.SESSION_TOKEN_TYPE)
    assert user_id == "user-123"


def test_reset_token_rejected_as_session_token():
    token = jwt_tokens.create_reset_token("user-123")
    with pytest.raises(Exception):
        jwt_tokens.decode_token(token, jwt_tokens.SESSION_TOKEN_TYPE)


def test_expired_token_is_rejected():
    token = jwt_tokens.create_token("user-123", jwt_tokens.SESSION_TOKEN_TYPE, ttl_seconds=-1)
    with pytest.raises(Exception):
        jwt_tokens.decode_token(token, jwt_tokens.SESSION_TOKEN_TYPE)
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_jwt.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'auth.jwt'`

- [ ] **Step 3: Write `backend/auth/jwt.py`**

```python
import time

import jwt as pyjwt

from config import JWT_SECRET

ALGORITHM = "HS256"
SESSION_TOKEN_TYPE = "session"
RESET_TOKEN_TYPE = "reset"
SESSION_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60
RESET_TOKEN_TTL_SECONDS = 10 * 60


def create_token(user_id: str, token_type: str, ttl_seconds: int) -> str:
    payload = {
        "sub": user_id,
        "type": token_type,
        "exp": int(time.time()) + ttl_seconds,
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def create_session_token(user_id: str) -> str:
    return create_token(user_id, SESSION_TOKEN_TYPE, SESSION_TOKEN_TTL_SECONDS)


def create_reset_token(user_id: str) -> str:
    return create_token(user_id, RESET_TOKEN_TYPE, RESET_TOKEN_TTL_SECONDS)


def decode_token(token: str, expected_type: str) -> str:
    payload = pyjwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
    if payload.get("type") != expected_type:
        raise pyjwt.InvalidTokenError("unexpected token type")
    return payload["sub"]
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_jwt.py -v`
Expected: `3 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/auth/jwt.py backend/tests/test_jwt.py
git commit -m "feat(auth): add session and reset JWT helpers"
```

---

### Task 5: Request/response schemas and security questions constant

**Files:**
- Create: `backend/auth/schemas.py`
- Create: `backend/tests/test_schemas.py`

**Interfaces:**
- Produces: `schemas.SECURITY_QUESTIONS: tuple[str, ...]` (the 4 questions from Global Constraints, in order), `schemas.RegisterRequest`, `schemas.LoginRequest`, `schemas.GoogleAuthRequest`, `schemas.ForgotPasswordLookupRequest`, `schemas.ForgotPasswordLookupResponse`, `schemas.ForgotPasswordVerifyRequest`, `schemas.ForgotPasswordVerifyResponse`, `schemas.ForgotPasswordResetRequest`, `schemas.UserResponse` (Pydantic `BaseModel`s)

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_schemas.py`:

```python
import pytest
from pydantic import ValidationError

from auth import schemas


def test_security_questions_has_four_entries():
    assert len(schemas.SECURITY_QUESTIONS) == 4
    assert schemas.SECURITY_QUESTIONS[0] == "¿Quién es la persona que peor te cae?"


def test_register_request_rejects_unknown_security_question():
    with pytest.raises(ValidationError):
        schemas.RegisterRequest(
            name="Ana",
            email="ana@example.com",
            password="supersecret123",
            security_question="¿Cuál es tu color favorito?",
            security_answer="azul",
        )


def test_register_request_rejects_short_password():
    with pytest.raises(ValidationError):
        schemas.RegisterRequest(
            name="Ana",
            email="ana@example.com",
            password="short",
            security_question=schemas.SECURITY_QUESTIONS[0],
            security_answer="nadie",
        )


def test_register_request_accepts_valid_payload():
    req = schemas.RegisterRequest(
        name="Ana",
        email="ana@example.com",
        password="supersecret123",
        security_question=schemas.SECURITY_QUESTIONS[0],
        security_answer="nadie",
    )
    assert req.email == "ana@example.com"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_schemas.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'auth.schemas'`

- [ ] **Step 3: Write `backend/auth/schemas.py`**

```python
import typing
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

SecurityQuestion = Literal[
    "¿Quién es la persona que peor te cae?",
    "¿Quién es la persona que mejor te cae?",
    "¿Qué canción le dedicarías a quien te cae mal?",
    "¿Qué canción le dedicarías a quien te cae bien?",
]
SECURITY_QUESTIONS: tuple[str, ...] = typing.get_args(SecurityQuestion)


class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str
    security_question: SecurityQuestion
    security_answer: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v

    @field_validator("security_answer")
    @classmethod
    def answer_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Security answer cannot be blank")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    id_token: str


class ForgotPasswordLookupRequest(BaseModel):
    email: EmailStr


class ForgotPasswordLookupResponse(BaseModel):
    security_question: str


class ForgotPasswordVerifyRequest(BaseModel):
    email: EmailStr
    security_answer: str


class ForgotPasswordVerifyResponse(BaseModel):
    reset_token: str


class ForgotPasswordResetRequest(BaseModel):
    reset_token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_schemas.py -v`
Expected: `4 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/auth/schemas.py backend/tests/test_schemas.py
git commit -m "feat(auth): add auth request/response schemas"
```

---

### Task 6: Register endpoint

**Files:**
- Create: `backend/routers/auth.py`
- Modify: `backend/main.py`
- Modify: `backend/tests/conftest.py`
- Create: `backend/tests/test_auth_register.py`

**Interfaces:**
- Consumes: `db.get_db`, `models.User`, `auth.security.hash_password`, `auth.security.hash_security_answer`, `auth.jwt.create_session_token`, `auth.jwt.SESSION_TOKEN_TTL_SECONDS`, `auth.schemas.RegisterRequest`, `auth.schemas.UserResponse`
- Produces: `router` (FastAPI `APIRouter`, prefix `/auth`) mounted in `main.py`; `POST /api/auth/register`; test fixture `client` (`httpx.AsyncClient` bound to the app with `get_db` overridden to a fresh in-memory DB per test)

- [ ] **Step 1: Add the `client` test fixture**

Append to `backend/tests/conftest.py` (keep the existing `make_test_engine`/`db_session` from Task 1):

```python
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker

from db import Base, get_db
from main import app


@pytest_asyncio.fixture
async def client():
    engine = make_test_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()
    await engine.dispose()
```

(The two `import pytest_asyncio` lines will duplicate — remove the first one so there's a single import block at the top of the file alongside the existing imports.)

- [ ] **Step 2: Write the failing test**

Create `backend/tests/test_auth_register.py`:

```python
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && python -m pytest tests/test_auth_register.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'routers.auth'`

- [ ] **Step 4: Write `backend/routers/auth.py`**

```python
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import models
from auth.jwt import SESSION_TOKEN_TTL_SECONDS, create_session_token
from auth.schemas import RegisterRequest, UserResponse
from auth.security import hash_password, hash_security_answer
from config import IS_PRODUCTION
from db import get_db

router = APIRouter(prefix="/auth", tags=["auth"])

SESSION_COOKIE_NAME = "kof_session"


def set_session_cookie(response: Response, user_id: str) -> None:
    token = create_session_token(user_id)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=IS_PRODUCTION,
        max_age=SESSION_TOKEN_TTL_SECONDS,
        path="/",
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)
) -> models.User:
    existing = await db.execute(select(models.User).where(models.User.email == payload.email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "El correo ya está registrado.")

    user = models.User(
        email=payload.email,
        name=payload.name,
        password_hash=hash_password(payload.password),
        security_question=payload.security_question,
        security_answer_hash=hash_security_answer(payload.security_answer),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    set_session_cookie(response, user.id)
    return user
```

- [ ] **Step 5: Mount the router in `main.py`**

In `backend/main.py`, add `auth` to the router import (line 8) and register it:

```python
from routers import auth, convertir, diarios, documentos, indicadores, notas
```

Add alongside the other `include_router` calls (after line 41):

```python
app.include_router(auth.router, prefix="/api")
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && python -m pytest tests/test_auth_register.py -v`
Expected: `2 passed`

- [ ] **Step 7: Commit**

```bash
git add backend/routers/auth.py backend/main.py backend/tests/conftest.py backend/tests/test_auth_register.py
git commit -m "feat(auth): add POST /api/auth/register"
```

---

### Task 7: Login endpoint

**Files:**
- Modify: `backend/routers/auth.py`
- Create: `backend/tests/test_auth_login.py`

**Interfaces:**
- Consumes: `auth.security.verify_password`, `auth.schemas.LoginRequest`, `set_session_cookie` (Task 6)
- Produces: `POST /api/auth/login`

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_auth_login.py`:

```python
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_auth_login.py -v`
Expected: FAIL with `404 Not Found` assertions (route doesn't exist yet)

- [ ] **Step 3: Add the login endpoint to `backend/routers/auth.py`**

Add these imports to the top of the file:

```python
from auth.schemas import LoginRequest
from auth.security import verify_password
```

Append the endpoint after `register`:

```python
@router.post("/login", response_model=UserResponse)
async def login(
    payload: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)
) -> models.User:
    result = await db.execute(select(models.User).where(models.User.email == payload.email))
    user = result.scalar_one_or_none()

    if user is not None and user.password_hash is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Esta cuenta usa Google para iniciar sesión. Usa el botón de Google.",
        )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos.")

    set_session_cookie(response, user.id)
    return user
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_auth_login.py -v`
Expected: `3 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/routers/auth.py backend/tests/test_auth_login.py
git commit -m "feat(auth): add POST /api/auth/login"
```

---

### Task 8: Session endpoints — `/me` and `/logout`

**Files:**
- Modify: `backend/routers/auth.py`
- Create: `backend/tests/test_auth_me_logout.py`

**Interfaces:**
- Consumes: `auth.jwt.decode_token`, `auth.jwt.SESSION_TOKEN_TYPE`, `SESSION_COOKIE_NAME` (Task 6)
- Produces: `get_current_user` FastAPI dependency (`models.User`), `GET /api/auth/me`, `POST /api/auth/logout`

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_auth_me_logout.py`:

```python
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
```

Note: `test_me_without_cookie_is_unauthorized` uses the shared `client` fixture, which starts with no cookies — this is safe because each test gets a fresh `AsyncClient`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_auth_me_logout.py -v`
Expected: FAIL with `404 Not Found` assertions

- [ ] **Step 3: Add `get_current_user`, `/me`, and `/logout` to `backend/routers/auth.py`**

Add these imports to the top of the file:

```python
from fastapi import Cookie
from auth.jwt import SESSION_TOKEN_TYPE, decode_token
```

Append after the `login` endpoint:

```python
async def get_current_user(
    kof_session: str | None = Cookie(default=None),
    db: AsyncSession = Depends(get_db),
) -> models.User:
    if kof_session is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "No autenticado.")
    try:
        user_id = decode_token(kof_session, SESSION_TOKEN_TYPE)
    except Exception:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesión inválida.")

    result = await db.execute(select(models.User).where(models.User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sesión inválida.")
    return user


@router.get("/me", response_model=UserResponse)
async def me(current_user: models.User = Depends(get_current_user)) -> models.User:
    return current_user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_auth_me_logout.py -v`
Expected: `3 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/routers/auth.py backend/tests/test_auth_me_logout.py
git commit -m "feat(auth): add GET /api/auth/me and POST /api/auth/logout"
```

---

### Task 9: Google sign-in endpoint

**Files:**
- Create: `backend/auth/google.py`
- Modify: `backend/routers/auth.py`
- Create: `backend/tests/test_auth_google.py`

**Interfaces:**
- Consumes: `config.GOOGLE_CLIENT_ID`, `auth.schemas.GoogleAuthRequest`, `set_session_cookie` (Task 6)
- Produces: `auth.google.verify_google_id_token(id_token: str) -> dict` (returns claims with at least `sub`, `email`, and optionally `name`; raises `ValueError` if invalid), `POST /api/auth/google`

- [ ] **Step 1: Write `backend/auth/google.py`**

```python
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from config import GOOGLE_CLIENT_ID


def verify_google_id_token(token: str) -> dict:
    """Verify a Google Identity Services ID token and return its claims.

    Raises ValueError if the token is invalid or was issued for a different client.
    """
    return google_id_token.verify_oauth2_token(token, google_requests.Request(), GOOGLE_CLIENT_ID)
```

- [ ] **Step 2: Write the failing tests**

Create `backend/tests/test_auth_google.py`. These tests monkeypatch `routers.auth.verify_google_id_token` so no real network call to Google happens:

```python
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_auth_google.py -v`
Expected: FAIL with `404 Not Found` assertions

- [ ] **Step 4: Add the Google endpoint to `backend/routers/auth.py`**

Add these imports to the top of the file:

```python
from starlette.concurrency import run_in_threadpool

from auth.google import verify_google_id_token
from auth.schemas import GoogleAuthRequest
```

Append the endpoint:

```python
@router.post("/google", response_model=UserResponse)
async def google_auth(
    payload: GoogleAuthRequest, response: Response, db: AsyncSession = Depends(get_db)
) -> models.User:
    try:
        claims = await run_in_threadpool(verify_google_id_token, payload.id_token)
    except ValueError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token de Google inválido.")

    google_id = claims["sub"]
    email = claims["email"]
    name = claims.get("name", email.split("@")[0])

    result = await db.execute(select(models.User).where(models.User.google_id == google_id))
    user = result.scalar_one_or_none()

    if user is None:
        result = await db.execute(select(models.User).where(models.User.email == email))
        user = result.scalar_one_or_none()
        if user is not None:
            user.google_id = google_id
        else:
            user = models.User(email=email, name=name, google_id=google_id)
            db.add(user)
        await db.commit()
        await db.refresh(user)

    set_session_cookie(response, user.id)
    return user
```

Note: `verify_google_id_token` is imported directly into `routers/auth.py`'s namespace so tests can monkeypatch `auth_router.verify_google_id_token` — calling it as a bare name (not `google.verify_google_id_token(...)`) inside `google_auth` is required for the monkeypatch to take effect.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_auth_google.py -v`
Expected: `3 passed`

- [ ] **Step 6: Commit**

```bash
git add backend/auth/google.py backend/routers/auth.py backend/tests/test_auth_google.py
git commit -m "feat(auth): add POST /api/auth/google"
```

---

### Task 10: Password recovery endpoints

**Files:**
- Modify: `backend/routers/auth.py`
- Create: `backend/tests/test_auth_forgot_password.py`

**Interfaces:**
- Consumes: `auth.security.verify_security_answer`, `auth.jwt.create_reset_token`, `auth.jwt.decode_token`, `auth.jwt.RESET_TOKEN_TYPE`, `auth.security.hash_password`, all forgot-password schemas (Task 5)
- Produces: `POST /api/auth/forgot-password/lookup`, `POST /api/auth/forgot-password/verify`, `POST /api/auth/forgot-password/reset`

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_auth_forgot_password.py`:

```python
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_auth_forgot_password.py -v`
Expected: FAIL with `404 Not Found` assertions on the first three routes and a different failure shape on the fourth (route missing)

- [ ] **Step 3: Add the recovery endpoints to `backend/routers/auth.py`**

Add these imports to the top of the file:

```python
from auth.jwt import RESET_TOKEN_TYPE, create_reset_token
from auth.schemas import (
    ForgotPasswordLookupRequest,
    ForgotPasswordLookupResponse,
    ForgotPasswordResetRequest,
    ForgotPasswordVerifyRequest,
    ForgotPasswordVerifyResponse,
)
from auth.security import verify_security_answer
```

Append the endpoints:

```python
@router.post("/forgot-password/lookup", response_model=ForgotPasswordLookupResponse)
async def forgot_password_lookup(
    payload: ForgotPasswordLookupRequest, db: AsyncSession = Depends(get_db)
) -> ForgotPasswordLookupResponse:
    result = await db.execute(select(models.User).where(models.User.email == payload.email))
    user = result.scalar_one_or_none()
    if user is None or user.security_question is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No se pudo iniciar la recuperación.")
    return ForgotPasswordLookupResponse(security_question=user.security_question)


@router.post("/forgot-password/verify", response_model=ForgotPasswordVerifyResponse)
async def forgot_password_verify(
    payload: ForgotPasswordVerifyRequest, db: AsyncSession = Depends(get_db)
) -> ForgotPasswordVerifyResponse:
    result = await db.execute(select(models.User).where(models.User.email == payload.email))
    user = result.scalar_one_or_none()
    if (
        user is None
        or user.security_answer_hash is None
        or not verify_security_answer(payload.security_answer, user.security_answer_hash)
    ):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Respuesta incorrecta.")

    reset_token = create_reset_token(user.id)
    return ForgotPasswordVerifyResponse(reset_token=reset_token)


@router.post("/forgot-password/reset", status_code=status.HTTP_204_NO_CONTENT)
async def forgot_password_reset(
    payload: ForgotPasswordResetRequest, db: AsyncSession = Depends(get_db)
) -> None:
    try:
        user_id = decode_token(payload.reset_token, RESET_TOKEN_TYPE)
    except Exception:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Token de recuperación inválido o expirado.")

    result = await db.execute(select(models.User).where(models.User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Token de recuperación inválido o expirado.")

    user.password_hash = hash_password(payload.new_password)
    await db.commit()
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_auth_forgot_password.py -v`
Expected: `4 passed`

- [ ] **Step 5: Run the full backend test suite**

Run: `cd backend && python -m pytest -v`
Expected: all tests across `tests/test_models.py`, `tests/test_security.py`, `tests/test_jwt.py`, `tests/test_schemas.py`, `tests/test_auth_register.py`, `tests/test_auth_login.py`, `tests/test_auth_me_logout.py`, `tests/test_auth_google.py`, `tests/test_auth_forgot_password.py` pass.

- [ ] **Step 6: Commit**

```bash
git add backend/routers/auth.py backend/tests/test_auth_forgot_password.py
git commit -m "feat(auth): add password recovery endpoints"
```

---

### Task 11: PostgreSQL service and environment wiring

**Files:**
- Modify: `docker-compose.yml`
- Create: `.env.example`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `config.DATABASE_URL`, `config.JWT_SECRET`, `config.GOOGLE_CLIENT_ID` (Task 1)
- Produces: a `db` service reachable from `backend` as `postgresql+asyncpg://kof:<password>@db:5432/kof`

- [ ] **Step 1: Add the `db` service to `docker-compose.yml`**

Replace the full file with:

```yaml
services:
  frontend:
    build:
      context: .
      dockerfile: Dockerfile.frontend
    ports:
      - "5173:5173"
    volumes:
      - .:/app
      - /app/node_modules
    environment:
      VITE_GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}
    depends_on:
      - backend

  backend:
    build:
      context: .
      dockerfile: Dockerfile.backend
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app/backend
      - kof_downloads:/app/backend/downloads
    environment:
      DATABASE_URL: postgresql+asyncpg://kof:${POSTGRES_PASSWORD}@db:5432/kof
      JWT_SECRET: ${JWT_SECRET}
      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}
    depends_on:
      - db

  db:
    image: postgres:16
    environment:
      POSTGRES_DB: kof
      POSTGRES_USER: kof
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - kof_db_data:/var/lib/postgresql/data

volumes:
  kof_downloads:
  kof_db_data:
```

- [ ] **Step 2: Document required environment variables**

Create `.env.example` in the repo root:

```
POSTGRES_PASSWORD=change-me
JWT_SECRET=change-me-to-a-long-random-string
GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
```

- [ ] **Step 3: Ignore the real `.env` file**

Add to `.gitignore` (if not already present):

```
.env
```

- [ ] **Step 4: Verify the stack starts and the Postgres URL is reachable**

```bash
cp .env.example .env
# edit .env with a real password before running in anything but a throwaway local environment
docker compose up -d db
docker compose exec db psql -U kof -d kof -c "\dt"
```

Expected: connects successfully and reports "Did not find any relations." (no tables yet — Alembic migrations from Task 2 are applied separately, e.g. `docker compose exec backend alembic upgrade head` once the app image includes the `backend/` code).

```bash
docker compose down
```

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml .env.example .gitignore
git commit -m "feat(auth): add PostgreSQL service and env wiring for auth"
```

---

## Self-Review Notes

- **Spec coverage:** register (Task 6), login (Task 7), Google (Task 9), forgot-password 3 steps (Task 10), sessions via JWT cookie (Tasks 4, 6, 8), data model (Task 1), migrations (Task 2), infra (Task 11) — all sections of the spec's backend scope are covered.
- **Type consistency:** `UserResponse.id` is `str` (matches `models.User.id: Column(String(36), ...)`); `decode_token` returns `str` everywhere it's consumed (Tasks 8, 10); `set_session_cookie`/`SESSION_COOKIE_NAME` defined once in Task 6 and reused, not redefined, in later tasks.
- **Ambiguity resolved:** login's distinct "this account uses Google" message (400) vs. the generic invalid-credentials message (401) is spelled out explicitly per the approved spec.
