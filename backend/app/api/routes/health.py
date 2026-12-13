from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user

router = APIRouter(tags=["health-and-auth"])


@router.get("/api/health")
async def health_check(settings: Settings = Depends(get_settings)):
    return {
        "status": "ok",
        "env": settings.app_env,
        "supabase_configured": settings.supabase_ready,
        "gemini_configured": settings.gemini_ready,
        "llm_provider": settings.llm_provider,
        "llm_model": settings.llm_model if settings.gemini_ready else None,
    }


@router.get("/api/auth/me")
async def get_authenticated_me(user: AuthenticatedUser = Depends(get_current_user)):
    return {
        "id": user.id,
        "phone": user.phone,
        "user_metadata": user.user_metadata,
    }
