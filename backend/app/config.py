from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str = ""
    mock_llm: bool = False
    database_url: str = "sqlite+aiosqlite:///./rehabridge.db"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8000"
    admin_api_token: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_mock_mode(self) -> bool:
        key = self.gemini_api_key.strip()
        return self.mock_llm or not key or key == "your_gemini_api_key_here"

settings = Settings()
