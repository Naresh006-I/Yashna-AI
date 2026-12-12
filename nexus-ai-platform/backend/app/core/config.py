"""Application configuration and filesystem path resolution."""

import os
from pathlib import Path
from typing import List
from pydantic import BaseModel

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
DATA_DIR = PROJECT_ROOT / "data"
AI_ENGINE_DIR = PROJECT_ROOT / "ai-engine"
ARTIFACTS_DIR = AI_ENGINE_DIR / "artifacts"
FRONTEND_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"
DB_PATH = DATA_DIR / "nexus.db"


def _parse_cors_origins() -> List[str]:
    env_val = os.getenv("CORS_ORIGINS", "").strip()
    if env_val:
        return [o.strip() for o in env_val.split(",") if o.strip()]
    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


class Settings(BaseModel):
    app_name: str = "Yashna Ai — NER Logistics Intelligence API"
    version: str = "2.0.0"
    api_prefix: str = "/api/v1"
    cors_origins: List[str] = _parse_cors_origins()


settings = Settings()
