from google.auth.transport import requests as google_requests
from google.oauth2 import id_token


def verify_google_id_token(credential: str, client_id: str) -> dict:
    payload = id_token.verify_oauth2_token(
        credential,
        google_requests.Request(),
        client_id,
    )
    email_verified = payload.get("email_verified")
    if email_verified is not True and str(email_verified).lower() != "true":
        raise ValueError("Google email is not verified")
    if not payload.get("sub") or not payload.get("email"):
        raise ValueError("Google identity is incomplete")
    return payload
