import unittest

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_access_token,
    decode_refresh_token,
    hash_password,
    verify_password,
)


class SecurityTests(unittest.TestCase):
    # Verify that hashing a password produces a salted hash that matches the original password only.
    def test_password_hash_and_verify(self) -> None:
        raw_password = "MyStrongPassword123!"
        hashed = hash_password(raw_password)

        self.assertIn("$", hashed)
        self.assertNotEqual(hashed, raw_password)
        self.assertTrue(verify_password(raw_password, hashed))
        self.assertFalse(verify_password("WrongPassword123!", hashed))
        self.assertFalse(verify_password(raw_password, "malformed-hash-without-dollar"))

    # Verify that hashing the same password twice creates two different salted hashes.
    def test_password_hash_uses_random_salt(self) -> None:
        hash_a = hash_password("SamePassword123!")
        hash_b = hash_password("SamePassword123!")
        self.assertNotEqual(hash_a, hash_b)

    # Verify that an access token encodes user claims and rejects refresh-token decoders or wrong secrets.
    def test_access_token_roundtrip_and_type_guard(self) -> None:
        secret = "unit-test-secret-key"
        token = create_access_token(
            user_id=42,
            email="learner@example.com",
            secret_key=secret,
            expires_minutes=15,
        )

        payload = decode_access_token(token, secret)
        self.assertEqual(payload["sub"], "42")
        self.assertEqual(payload["email"], "learner@example.com")
        self.assertEqual(payload["type"], "access")

        with self.assertRaises(ValueError):
            decode_refresh_token(token, secret)

        with self.assertRaises(ValueError):
            decode_access_token(token, "wrong-secret-key")

    # Verify that a refresh token decodes cleanly as a refresh token and cannot be used as an access token.
    def test_refresh_token_roundtrip_and_type_guard(self) -> None:
        secret = "unit-test-secret-key"
        token = create_refresh_token(
            user_id=7,
            email="refresh@example.com",
            secret_key=secret,
            expires_days=3,
        )

        payload = decode_refresh_token(token, secret)
        self.assertEqual(payload["sub"], "7")
        self.assertEqual(payload["type"], "refresh")

        with self.assertRaises(ValueError):
            decode_access_token(token, secret)

    # Verify that an already-expired token is rejected by decode_access_token.
    def test_expired_token_is_rejected(self) -> None:
        secret = "unit-test-secret-key"
        expired_token = create_access_token(
            user_id=1,
            email="expired@example.com",
            secret_key=secret,
            expires_minutes=-1,
        )

        with self.assertRaises(ValueError):
            decode_access_token(expired_token, secret)


if __name__ == "__main__":
    unittest.main()
