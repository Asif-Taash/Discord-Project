from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Discord Backend"
    app_version: str = "0.1.0"

    database_url: str = "postgresql+psycopg://discord:discord123@localhost:5432/discord_db"
    backend_cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://100.97.63.16:3000",
        "http://192.168.1.155:3000",
    ]

    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire: int = 15
    refresh_token_expire_days: int = 7
    password_reset_expire_minutes: int = 30
    expose_reset_token_for_dev: bool = True

    google_client_id: str = ""
    google_client_secret: str = ""
    google_oauth_redirect_uri: str = "http://localhost:8000/api/v1/auth/google/callback"
    frontend_base_url: str = "http://localhost:3000"

    auto_create_tables: bool = True

    @field_validator("backend_cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
