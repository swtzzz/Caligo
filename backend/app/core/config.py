from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "PayPal Hackathon - Payment Instruction Integrity"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    # SQLite Database
    DATABASE_URL: str = "sqlite:///./integrity.db"

    # Integrity Decision Engine Settings
    FLAG_AMOUNT_ANOMALY_THRESHOLD: float = 100000.00
    URGENCY_KEYWORDS: str = "urgent,immediately,new bank details,rush,asap,wire now"

    # AI Advisory Layer Settings
    AI_PROVIDER: str = "mock"
    AI_API_KEY: str = ""
    AI_MODEL: str = ""

    # Temporary Dev Stubs Settings (for local testing before teammate merges)
    ENABLE_DEV_STUBS: bool = False

    @property
    def urgency_keywords_list(self) -> List[str]:
        return [kw.strip().lower() for kw in self.URGENCY_KEYWORDS.split(",") if kw.strip()]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()

