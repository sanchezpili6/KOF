import uuid

from sqlalchemy import Boolean, Column, DateTime, String, false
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
    drive_folder_url = Column(String, nullable=True)
    drive_tutorial_dismissed = Column(Boolean, nullable=False, server_default=false(), default=False)
