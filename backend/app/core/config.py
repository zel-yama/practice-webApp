from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Practice WebApp API"
    debug: bool = True
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5555/practice_webapp"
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
    groq_model: str = "openai/gpt-oss-120b"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"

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
