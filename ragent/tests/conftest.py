import pytest
from app.config import settings

@pytest.fixture(autouse=True)
def reset_test_auth_and_state():
    """
    Ensures tests run cleanly in permissive mode by default,
    while individual security tests explicitly enable settings.ragent_api_key.
    """
    original_key = settings.ragent_api_key
    settings.ragent_api_key = None
    yield
    settings.ragent_api_key = original_key
