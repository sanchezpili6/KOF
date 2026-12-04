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
