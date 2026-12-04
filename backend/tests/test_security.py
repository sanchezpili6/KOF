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
