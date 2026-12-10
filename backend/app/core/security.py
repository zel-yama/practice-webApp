import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
from typing import Any


# Turn a plain-text password into a secure "salt$hash" string using scrypt
# so we never store real passwords in the database.
def hash_password(password: str) -> str:
    """Hash a plain-text password with a random salt using scrypt."""
    salt = secrets.token_hex(16)
    derived_key = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
    )
    return f"{salt}${derived_key.hex()}"


# Re-hash a login password with the stored salt and compare safely in constant time
# to check if the user entered the right password.
def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plain-text password against a stored 'salt$hash' value."""
    if "$" not in stored_hash:
        return False

    salt, expected_hex = stored_hash.split("$", maxsplit=1)
    derived_key = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
    )
    return hmac.compare_digest(derived_key.hex(), expected_hex)


# Convert raw bytes to URL-safe Base64 without "=" padding (required by JWT format).
def _b64url_encode(data: bytes) -> str:
    """Encode bytes into URL-safe Base64 without '=' padding (JWT format)."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


# Decode a URL-safe Base64 JWT segment back into bytes after restoring missing "=" padding.
def _b64url_decode(segment: str) -> bytes:
    """Decode a URL-safe Base64 JWT segment, restoring stripped '=' padding."""
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


# Internal helper that builds and signs a JWT ("header.payload.signature")
# with HS256 using the shared secret key and a specific token type ("access" or "refresh").
def _create_token(
    *,
    user_id: int,
    email: str,
    secret_key: str,
    expires_delta: timedelta,
    token_type: str,
) -> str:
    """Create a standard HS256-signed JWT with a specific token type."""
    now = datetime.now(timezone.utc)
    expires_at = now + expires_delta

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "email": email,
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }

    header_segment = _b64url_encode(
        json.dumps(header, separators=(",", ":")).encode("utf-8")
    )
    payload_segment = _b64url_encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    )
    signing_input = f"{header_segment}.{payload_segment}".encode("ascii")

    signature = hmac.new(
        secret_key.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    signature_segment = _b64url_encode(signature)

    return f"{header_segment}.{payload_segment}.{signature_segment}"


# Create a short-lived JWT access token used in the Authorization: Bearer header.
def create_access_token(
    *,
    user_id: int,
    email: str,
    secret_key: str,
    expires_minutes: int = 60,
) -> str:
    """Create a short-lived HS256-signed JWT access token."""
    return _create_token(
        user_id=user_id,
        email=email,
        secret_key=secret_key,
        expires_delta=timedelta(minutes=expires_minutes),
        token_type="access",
    )


# Create a longer-lived JWT refresh token used only to request new access tokens.
def create_refresh_token(
    *,
    user_id: int,
    email: str,
    secret_key: str,
    expires_days: int = 7,
) -> str:
    """Create a longer-lived HS256-signed JWT refresh token."""
    return _create_token(
        user_id=user_id,
        email=email,
        secret_key=secret_key,
        expires_delta=timedelta(days=expires_days),
        token_type="refresh",
    )


# Parse a JWT, verify its HMAC-SHA256 signature, check that it has not expired,
# and optionally make sure its "type" claim matches ("access" or "refresh").
def decode_token(
    token: str,
    secret_key: str,
    expected_type: str | None = None,
) -> dict[str, Any]:
    """Verify an HS256 JWT signature, expiration, and optional token type."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Invalid token format.")

    header_segment, payload_segment, signature_segment = parts

    try:
        header = json.loads(_b64url_decode(header_segment))
        payload = json.loads(_b64url_decode(payload_segment))
    except Exception as exc:
        raise ValueError("Invalid token encoding.") from exc

    if not isinstance(header, dict) or header.get("alg") != "HS256":
        raise ValueError("Unsupported token algorithm.")

    if not isinstance(payload, dict):
        raise ValueError("Invalid token payload.")

    signing_input = f"{header_segment}.{payload_segment}".encode("ascii")
    expected_signature = hmac.new(
        secret_key.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    expected_segment = _b64url_encode(expected_signature)

    if not hmac.compare_digest(signature_segment, expected_segment):
        raise ValueError("Invalid token signature.")

    exp = payload.get("exp")
    now_timestamp = int(datetime.now(timezone.utc).timestamp())
    if not isinstance(exp, int) or exp <= now_timestamp:
        raise ValueError("Token has expired.")

    if expected_type is not None:
        # Backward compatibility: tokens created before "type" was added default to "access".
        token_type = payload.get("type", "access")
        if token_type != expected_type:
            raise ValueError(f"Expected a {expected_type} token.")

    return payload


# Verify an access token (rejecting refresh tokens) and return its decoded payload.
def decode_access_token(token: str, secret_key: str) -> dict[str, Any]:
    """Verify an HS256 JWT access token and return its payload."""
    return decode_token(token, secret_key, expected_type="access")


# Verify a refresh token (rejecting access tokens) and return its decoded payload.
def decode_refresh_token(token: str, secret_key: str) -> dict[str, Any]:
    """Verify an HS256 JWT refresh token and return its payload."""
    return decode_token(token, secret_key, expected_type="refresh")
