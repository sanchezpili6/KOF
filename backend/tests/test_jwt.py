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
