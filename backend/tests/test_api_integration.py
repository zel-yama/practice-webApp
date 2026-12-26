import os
import unittest
import uuid

from sqlalchemy import text

from app.db.session import engine
from app.main import app

try:
    from fastapi.testclient import TestClient
except Exception:  # pragma: no cover - httpx is installed in CI / dev requirements
    TestClient = None  # type: ignore[assignment]


# Check whether PostgreSQL is currently reachable so local runs skip cleanly while CI fails loudly.
def _database_is_reachable() -> bool:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


class ApiIntegrationTests(unittest.TestCase):
    # Ensure TestClient and PostgreSQL are available before running end-to-end API tests.
    @classmethod
    def setUpClass(cls) -> None:
        is_ci = os.getenv("CI", "").lower() == "true"

        if TestClient is None:
            message = "httpx is not installed; install backend/requirements-dev.txt to run API integration tests."
            if is_ci:
                raise RuntimeError(message)
            raise unittest.SkipTest(message)

        if not _database_is_reachable():
            message = "PostgreSQL is not reachable; start DB with `make db-up && make migrate` to run integration tests."
            if is_ci:
                raise RuntimeError(message)
            raise unittest.SkipTest(message)

        cls.client = TestClient(app)

    # Verify /api/health reports both API ok and a live PostgreSQL connection.
    def test_health_endpoint_reports_connected_db(self) -> None:
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok", "database": "connected"})

    # Verify end-to-end auth flow (register -> login -> /me) and Games overview for a fresh user.
    def test_auth_and_games_overview_flow(self) -> None:
        unique_email = f"ci-{uuid.uuid4().hex[:10]}@example.com"
        password = "CiTestPassword123!"

        # 1. Register a brand-new user.
        register_res = self.client.post(
            "/api/auth/register",
            json={
                "first_name": "CI",
                "last_name": "Runner",
                "english_level": "B1",
                "interests": ["technology", "science"],
                "email": unique_email,
                "password": password,
                "confirm_password": password,
            },
        )
        self.assertEqual(register_res.status_code, 201, register_res.text)
        user_data = register_res.json()
        self.assertEqual(user_data["email"], unique_email)
        self.assertNotIn("password_hash", user_data)

        # 2. Log in and retrieve Bearer JWT tokens.
        login_res = self.client.post(
            "/api/auth/login",
            json={"email": unique_email, "password": password},
        )
        self.assertEqual(login_res.status_code, 200, login_res.text)
        tokens = login_res.json()
        headers = {"Authorization": f"Bearer {tokens['access_token']}"}

        # 3. Access protected /api/auth/me endpoint.
        me_res = self.client.get("/api/auth/me", headers=headers)
        self.assertEqual(me_res.status_code, 200, me_res.text)
        self.assertEqual(me_res.json()["email"], unique_email)

        # 4. Verify fresh user with empty Word Buffer gets automatic Random Words recommendation.
        overview_res = self.client.get("/api/games/overview", headers=headers)
        self.assertEqual(overview_res.status_code, 200, overview_res.text)
        overview = overview_res.json()
        self.assertTrue(overview["buffer_empty"])
        self.assertEqual(overview["recommended_source"], "random")

        # 5. Play Random Match Sprint with zero saved words.
        sprint_res = self.client.get("/api/games/match-sprint?source=random&batch_size=8", headers=headers)
        self.assertEqual(sprint_res.status_code, 200, sprint_res.text)
        sprint = sprint_res.json()
        self.assertEqual(sprint["source"], "random")
        self.assertEqual(len(sprint["cards"]), 8)


if __name__ == "__main__":
    unittest.main()
