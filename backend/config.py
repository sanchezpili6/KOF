import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite+aiosqlite:///./kof.db")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret-change-me")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
IS_PRODUCTION = os.environ.get("ENV", "development") == "production"
