from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.services.eligibility_service import evaluate_eligibility
from app.services.supabase_service import SupabaseUserClient

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("")
async def list_jobs(
    search: Optional[str] = Query(default=None),
    qualification: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    jobs = await client.list_jobs(search=search, qualification=qualification)
    return {"jobs": jobs, "count": len(jobs)}


@router.get("/{job_id}")
async def get_job_details(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    job = await client.get_job(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    return {"job": job}


@router.post("/{job_id}/eligibility")
async def check_job_eligibility(
    job_id: str,
    lang: Literal["en", "hi"] = Query(default="en"),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    job = await client.get_job(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    profile = (await client.get_profile(user.id)) or {}
    report = evaluate_eligibility(profile=profile, job=job, lang=lang)
    return {"job": job, "eligibility": report}
