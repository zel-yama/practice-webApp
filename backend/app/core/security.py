import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
from typing import Any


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


def _b64url_encode(data: bytes) -> str:
    """Encode bytes into URL-safe Base64 without '=' padding (JWT format)."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    """Decode a URL-safe Base64 JWT segment, restoring stripped '=' padding."""
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_access_token(
    *,
    user_id: int,
    email: str,
    secret_key: str,
    expires_minutes: int = 60,
) -> str:
    """Create a standard HS256-signed JWT access token."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=expires_minutes)

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "email": email,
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


def decode_access_token(token: str, secret_key: str) -> dict[str, Any]:
    """Verify an HS256 JWT signature and expiration, then return its payload."""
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

    return payload
