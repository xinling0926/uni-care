from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    app_name: str = "Uni-Care API"
    debug: bool = False

    database_url: str
    redis_url: str = "redis://localhost:6379"

    secret_key: str
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30

    gemini_api_key: str = ""
    google_cloud_credentials: str = ""

    vapid_private_key: str = ""
    vapid_public_key: str = ""
    vapid_claim_email: str = ""

    ocr_monthly_limit: int = 1000
    ocr_warning_threshold: int = 900

    class Config:
        env_file = "/Users/zhangcaili/www/uni-care/backend/.env"


@lru_cache
def get_settings() -> Settings:
    return Settings()
