from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

import models
from auth.google import verify_google_id_token
from auth.jwt import SESSION_TOKEN_TTL_SECONDS, create_session_token, SESSION_TOKEN_TYPE, decode_token
from auth.schemas import GoogleAuthRequest, LoginRequest, RegisterRequest, UserResponse
from auth.security import hash_password, hash_security_answer, verify_password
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
