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
