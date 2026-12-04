from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from config import GOOGLE_CLIENT_ID


def verify_google_id_token(token: str) -> dict:
    """Verify a Google Identity Services ID token and return its claims.

    Raises ValueError if the token is invalid or was issued for a different client.
    """
    return google_id_token.verify_oauth2_token(token, google_requests.Request(), GOOGLE_CLIENT_ID)
