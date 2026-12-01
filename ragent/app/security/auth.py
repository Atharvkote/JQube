import hmac
from typing import Optional
from fastapi import HTTPException, Security, status, Request
from fastapi.security import APIKeyHeader
from ..config import settings

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)

def verify_api_key(
    request: Request,
    api_key: Optional[str] = Security(api_key_header)
) -> Optional[str]:
    """
    Enforces API key authentication when settings.ragent_api_key is configured.
    Supports 'X-API-Key' header or 'Authorization: Bearer <key>'.
    When ragent_api_key is None (default in dev/test), authentication is permissive.
    """
    expected_key = settings.ragent_api_key
    if not expected_key:
        return None

    # Check X-API-Key header first
    provided = api_key

    # Fall back to Authorization header
    if not provided:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            provided = auth_header[7:].strip()

    if not provided or not hmac.compare_digest(provided, expected_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, missing, or unauthorized API Key. Provide valid X-API-Key or Bearer token.",
            headers={"WWW-Authenticate": "ApiKey"}
        )

    return provided
