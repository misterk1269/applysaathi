from __future__ import annotations

import datetime
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.schemas.models import ApplicationCreateRequest, ApplicationUpdateRequest
from app.services.supabase_service import SupabaseUserClient

router = APIRouter(prefix="/api/applications", tags=["applications"])


@router.get("")
async def list_applications(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    apps = await client.list_applications(user.id)
    return {"applications": apps}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_application_draft(
    body: ApplicationCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    job = await client.get_job(body.job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected job not found.")

    # Isi job ka adhoora draft pehle se ho to wahi wapas do, naya mat banao
    for existing in await client.list_applications(user.id):
        if existing.get("job_id") == body.job_id and existing.get("status") != "submitted_demo":
            return {"application": existing}

    profile = (await client.get_profile(user.id)) or {}
    # Seed draft application_data from saved profile without overwriting explicit values passed by user
    seeded: Dict[str, Any] = {}
    for key in (
        "full_name",
        "father_name",
        "mother_name",
        "dob",
        "gender",
        "category",
        "mobile_number",
        "email",
        "address",
        "district",
        "pincode",
        "qualification",
        "board",
        "passing_year",
        "percentage",
    ):
        if profile.get(key):
            seeded[key] = profile[key]
    seeded.update(body.application_data or {})

    app_row = await client.create_application(
        user_id=user.id,
        job_id=body.job_id,
        app_status=body.status,
        application_data=seeded,
    )
    return {"application": app_row}


@router.get("/{app_id}")
async def get_application_detail(
    app_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    app_row = await client.get_application(user.id, app_id)
    if not app_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    return {"application": app_row}


@router.patch("/{app_id}")
async def update_application_draft(
    app_id: str,
    body: ApplicationUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    payload: Dict[str, Any] = {}
    if body.status is not None:
        payload["status"] = body.status
    if body.application_data is not None:
        payload["application_data"] = body.application_data
    payload["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()

    try:
        updated = await client.update_application(user.id, app_id, payload)
    except HTTPException:
        # Retry without updated_at if migration SQL hasn't added updated_at to applications yet
        payload.pop("updated_at", None)
        updated = await client.update_application(user.id, app_id, payload)
    return {"application": updated}


@router.delete("/{app_id}")
async def delete_draft_application(
    app_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    await client.delete_application(user.id, app_id)
    return {"deleted": True, "id": app_id}
