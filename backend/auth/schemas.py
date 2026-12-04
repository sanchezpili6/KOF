import re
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
    drive_folder_url: str | None = None
    drive_tutorial_dismissed: bool = False


DRIVE_FOLDER_RE = re.compile(r"^https://drive\.google\.com/drive/(u/\d+/)?folders/[A-Za-z0-9_-]+/?(\?.*)?$")


class PreferencesUpdate(BaseModel):
    drive_folder_url: str | None = None
    drive_tutorial_dismissed: bool | None = None

    @field_validator("drive_folder_url")
    @classmethod
    def drive_folder_link(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if v == "":
            return None
        if not DRIVE_FOLDER_RE.match(v):
            raise ValueError(
                "Pega el link de una carpeta de Google Drive (https://drive.google.com/drive/folders/...)."
            )
        return v
