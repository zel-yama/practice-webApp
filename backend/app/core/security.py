import hashlib
import hmac
import secrets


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
    salt, expected_hex = stored_hash.split("$", maxsplit=1)
    derived_key = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
    )
    return hmac.compare_digest(derived_key.hex(), expected_hex)
