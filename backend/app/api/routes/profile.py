from __future__ import annotations

import datetime
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.schemas.models import ProfileResponse, ProfileUpdate
from app.services.supabase_service import SupabaseUserClient
from app.services.validation_service import (
    FIELDS,
    clean_field,
    compute_profile_completion,
)

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _build_profile_response(
    user: AuthenticatedUser,
    row: Dict[str, Any] | None,
    schema_migration_needed: bool = False,
) -> ProfileResponse:
    merged: Dict[str, Any] = dict(row or {})
    merged.setdefault("id", user.id)
    if not merged.get("mobile_number") and user.phone:
        cleaned_mob, _ = clean_field("mobile_number", user.phone)
        if cleaned_mob:
            merged["mobile_number"] = cleaned_mob
    if not merged.get("preferred_language"):
        merged["preferred_language"] = (
            user.user_metadata.get("preferred_language") or "en"
        )

    # Check if extended columns are absent from Supabase row
    if row is not None and "father_name" not in row:
        schema_migration_needed = True

    field_status = dict(merged.get("field_status") or {})
    if merged.get("mobile_number") and "mobile_number" not in field_status:
        field_status["mobile_number"] = "verified"
    merged["field_status"] = field_status

    pct, missing, needs_review = compute_profile_completion(merged)

    return ProfileResponse(
        id=str(merged["id"]),
        full_name=merged.get("full_name"),
        mobile_number=merged.get("mobile_number"),
        preferred_language=str(merged.get("preferred_language") or "en"),
        father_name=merged.get("father_name"),
        mother_name=merged.get("mother_name"),
        dob=str(merged["dob"])[:10] if merged.get("dob") else None,
        gender=merged.get("gender"),
        category=merged.get("category"),
        email=merged.get("email"),
        address=merged.get("address"),
        district=merged.get("district"),
        pincode=merged.get("pincode"),
        qualification=merged.get("qualification"),
        board=merged.get("board"),
        passing_year=merged.get("passing_year"),
        percentage=merged.get("percentage"),
        field_status=field_status,
        onboarding_completed=bool(merged.get("onboarding_completed", False)),
        consent_accepted_at=merged.get("consent_accepted_at"),
        completion_percent=pct,
        missing_fields=missing,
        needs_review_fields=needs_review,
        schema_migration_needed=schema_migration_needed,
    )


@router.get("", response_model=ProfileResponse)
async def get_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    row = await client.get_profile(user.id)
    return _build_profile_response(user, row)


@router.put("", response_model=ProfileResponse)
async def update_profile(
    body: ProfileUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    existing = (await client.get_profile(user.id)) or {}
    field_status = dict(existing.get("field_status") or {})

    raw_data = body.model_dump(exclude_unset=True)
    to_save: Dict[str, Any] = {}
    errors: Dict[str, str] = {}

    for key, val in raw_data.items():
        if key in ("preferred_language", "onboarding_completed"):
            to_save[key] = val
            continue
        if key == "consent_accepted":
            if val:
                to_save["consent_accepted_at"] = datetime.datetime.now(
                    datetime.timezone.utc
                ).isoformat()
            continue
        if key == "field_status" and isinstance(val, dict):
            field_status.update(val)
            continue
        if key in FIELDS:
            if val is None or str(val).strip() == "":
                to_save[key] = None
                field_status.pop(key, None)
                continue
            cleaned, err = clean_field(key, val)
            if err or cleaned is None:
                errors[key] = f"Invalid value for {key}"
            else:
                to_save[key] = cleaned
                if existing.get(key) != cleaned or key not in field_status:
                    field_status[key] = "manual"

    if errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "Validation failed for one or more profile fields.", "errors": errors},
        )

    to_save["field_status"] = field_status
    to_save["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()

    saved_row, migration_needed = await client.upsert_profile(user.id, to_save)
    return _build_profile_response(user, saved_row, schema_migration_needed=migration_needed)


@router.post("/validate")
async def validate_profile_payload(
    body: ProfileUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
):
    raw_data = body.model_dump(exclude_unset=True)
    cleaned_map: Dict[str, str] = {}
    errors: Dict[str, str] = {}
    for key, val in raw_data.items():
        if key in FIELDS and val not in (None, ""):
            cleaned, err = clean_field(key, val)
            if err or cleaned is None:
                errors[key] = err or "invalid"
            else:
                cleaned_map[key] = cleaned
    return {
        "user_id": user.id,
        "valid": len(errors) == 0,
        "cleaned": cleaned_map,
        "errors": errors,
    }
