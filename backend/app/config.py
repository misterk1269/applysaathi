from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


def _read_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, raw_val = stripped.split("=", 1)
        values[key.strip()] = raw_val.strip().strip('"').strip("'")
    return values


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_service_role_key: str = ""

    gemini_api_key: str = ""
    llm_api_key: str = ""
    llm_provider: str = "gemini"
    llm_model: str = "gemini-2.5-flash"
    llm_base_url: str = ""

    @property
    def active_llm_key(self) -> str:
        return (self.gemini_api_key or self.llm_api_key or "").strip()

    @property
    def cors_origin_list(self) -> List[str]:
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def supabase_ready(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_publishable_key.strip())

    @property
    def gemini_ready(self) -> bool:
        return bool(self.active_llm_key and self.llm_model.strip())


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    # In local dev, reuse public Supabase URL / publishable key from ../frontend/.env.local if omitted in backend/.env.
    backend_dir = Path(__file__).resolve().parent.parent
    frontend_env = _read_env_file(backend_dir.parent / "frontend" / ".env.local")
    if not settings.supabase_url:
        settings.supabase_url = frontend_env.get("NEXT_PUBLIC_SUPABASE_URL", "")
    if not settings.supabase_publishable_key:
        settings.supabase_publishable_key = frontend_env.get(
            "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", ""
        )
    # Also respect root .env if present for LLM_* vars
    root_env = _read_env_file(backend_dir.parent / ".env")
    if not settings.gemini_api_key and not settings.llm_api_key:
        settings.llm_api_key = root_env.get("LLM_API_KEY", os.getenv("LLM_API_KEY", ""))
    return settings
