from __future__ import annotations

import datetime
import time
from typing import Any, Dict

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.schemas.models import ConfirmOcrRequest, OcrResultResponse
from app.services.ocr_service import (
    ALLOWED_DOC_TYPES,
    run_document_ocr,
    validate_upload_magic_bytes,
)
from app.services.supabase_service import SupabaseUserClient
from app.services.validation_service import FIELDS, clean_field

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.get("")
async def list_documents(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    docs = await client.list_documents(user.id)
    enriched = []
    for doc in docs:
        item = dict(doc)
        try:
            item["signed_url"] = await client.create_signed_url(doc["file_path"], expires_in=300)
        except Exception:
            item["signed_url"] = None
        enriched.append(item)
    return {"documents": enriched}


@router.post("/upload")
async def upload_document(
    document_type: str = Form(...),
    consent_confirmed: bool = Form(default=False),
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    if document_type not in ALLOWED_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported document_type. Allowed: {sorted(ALLOWED_DOC_TYPES)}",
        )
    if document_type in ("caste_certificate", "domicile_certificate", "other") and not consent_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user consent is required before uploading supporting certificates.",
        )

    content = await file.read()
    mime_type, ext = validate_upload_magic_bytes(content, file.content_type or "application/octet-stream")

    client = SupabaseUserClient(settings, user.access_token)
    timestamp = int(time.time())
    # Must start with <user_id>/ to satisfy User_document RLS policy: (storage.foldername(name))[1] = auth.uid()::text
    object_path = f"{user.id}/{document_type}_{timestamp}{ext}"

    await client.upload_storage_object(object_path, content, mime_type)

    # Remove previous record of same document_type (replace cleanly since no UPDATE policy exists on user_documents)
    existing_docs = await client.list_documents(user.id)
    for old_doc in existing_docs:
        if old_doc.get("document_type") == document_type:
            await client.delete_document_record(user.id, old_doc["id"])
            if old_doc.get("file_path") and old_doc["file_path"] != object_path:
                await client.delete_storage_object(old_doc["file_path"])

    record = await client.create_document_record(user.id, document_type, object_path)
    signed_url = await client.create_signed_url(object_path, expires_in=300)

    return {
        "document": {
            **record,
            "mime_type": mime_type,
            "size_kb": round(len(content) / 1024, 1),
            "signed_url": signed_url,
        }
    }


@router.get("/{doc_id}/signed-url")
async def get_document_signed_url(
    doc_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    doc = await client.get_document(user.id, doc_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    signed_url = await client.create_signed_url(doc["file_path"], expires_in=300)
    return {"signed_url": signed_url, "expires_in": 300}


@router.post("/{doc_id}/ocr", response_model=OcrResultResponse)
async def extract_document_ocr(
    doc_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    doc = await client.get_document(user.id, doc_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    file_bytes = await client.download_storage_object(doc["file_path"])
    mime_type, _ = validate_upload_magic_bytes(file_bytes, "application/octet-stream")
    profile = (await client.get_profile(user.id)) or {}

    return await run_document_ocr(
        settings=settings,
        document_id=doc["id"],
        document_type=doc["document_type"],
        file_bytes=file_bytes,
        mime_type=mime_type,
        existing_profile=profile,
    )


@router.post("/confirm-ocr")
async def confirm_ocr_fields(
    body: ConfirmOcrRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    """Saves ONLY user-confirmed OCR fields to profile with 'verified' status."""
    client = SupabaseUserClient(settings, user.access_token)
    existing = (await client.get_profile(user.id)) or {}
    field_status = dict(existing.get("field_status") or {})

    updates: Dict[str, Any] = {}
    errors: Dict[str, str] = {}
    for key, val in body.approved_fields.items():
        if key not in FIELDS or val in (None, ""):
            continue
        cleaned, err = clean_field(key, val)
        if err or cleaned is None:
            errors[key] = err or "invalid"
        else:
            updates[key] = cleaned
            field_status[key] = "verified"

    if errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "Some confirmed values failed format validation.", "errors": errors},
        )

    updates["field_status"] = field_status
    updates["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    saved_row, migration_needed = await client.upsert_profile(user.id, updates)
    return {
        "saved_fields": list(updates.keys()),
        "profile": saved_row,
        "schema_migration_needed": migration_needed,
    }


@router.delete("/{doc_id}")
async def delete_document(
    doc_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    doc = await client.get_document(user.id, doc_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    await client.delete_storage_object(doc["file_path"])
    await client.delete_document_record(user.id, doc_id)
    return {"deleted": True, "id": doc_id}
