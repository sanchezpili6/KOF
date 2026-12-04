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
