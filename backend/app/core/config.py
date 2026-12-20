from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Practice WebApp API"
    debug: bool = True
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/practice_webapp"
    cors_origins: list[str] = ["http://localhost:3000"]
    jwt_secret_key: str = "dev-secret-key-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60
    jwt_refresh_token_expire_days: int = 7
    guardian_api_key: str = "test"
    news_cache_ttl_seconds: int = 900
    ai_provider: str = "auto"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"
    seed_user_email: str = "demo@practicewebapp.com"
    seed_user_password: str = "Password123!"
    seed_user_first_name: str = "Demo"
    seed_user_last_name: str = "Learner"
    seed_user_english_level: str = "B1"
    seed_user_interests: list[str] = ["technology", "science", "world"]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


# Load settings from environment / .env once and cache the result in memory
# so we do not re-read the .env file on every incoming HTTP request.
@lru_cache
def get_settings() -> Settings:
    return Settings()
