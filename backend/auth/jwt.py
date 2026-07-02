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
