import unittest

from app.core.config import Settings
from app.main import app
from app.services.writing_ai import analyze_daily_note


class WritingAndAppSmokeTests(unittest.TestCase):
    # Verify the offline local Syntax Coach analyzes a daily note and catches common learner mistakes.
    def test_local_syntax_coach_detects_common_errors(self) -> None:
        settings = Settings(
            ai_provider="local",
            gemini_api_key="",
            groq_api_key="",
            openrouter_api_key="",
        )
        feedback = analyze_daily_note(
            title="Busy Monday",
            content="Yesterday I didn't went to the park becuase I had alot of homeworks.",
            english_level="B1",
            settings=settings,
        )

        self.assertEqual(feedback.ai_source, "local_coach")
        self.assertIn("didn't go", feedback.corrected_text.lower())
        self.assertIn("because", feedback.corrected_text.lower())
        self.assertIn("a lot", feedback.corrected_text.lower())
        self.assertIn("homework", feedback.corrected_text.lower())
        self.assertGreaterEqual(len(feedback.lessons), 1)
        self.assertGreaterEqual(len(feedback.suggested_words), 1)

    # Verify the FastAPI OpenAPI schema builds cleanly and mounts all core module API routes.
    def test_fastapi_routes_registered(self) -> None:
        route_paths = set(app.openapi()["paths"].keys())
        expected_paths = {
            "/",
            "/api/health",
            "/api/auth/register",
            "/api/auth/login",
            "/api/auth/me",
            "/api/words",
            "/api/news",
            "/api/listening/search",
            "/api/writing/notes",
            "/api/games/overview",
            "/api/games/match-sprint",
        }
        missing = expected_paths - route_paths
        self.assertFalse(missing, f"Missing expected FastAPI routes: {sorted(missing)}")


if __name__ == "__main__":
    unittest.main()
