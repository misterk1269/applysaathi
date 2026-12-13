from __future__ import annotations

import io
import re
from typing import Any, Dict, List, Tuple

from fastapi import HTTPException, status
from pypdf import PdfReader

from app.config import Settings
from app.services.llm_service import read_document_with_gemini
from app.services.validation_service import (
    REQUIRED_PROFILE_FIELDS,
    clean_field,
    normalize_indic_digits,
)

ALLOWED_DOC_TYPES = {
    "marksheet",
    "photo",
    "signature",
    "caste_certificate",
    "domicile_certificate",
    "other",
}

MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB


def validate_upload_magic_bytes(content: bytes, declared_mime: str) -> Tuple[str, str]:
    """Validates file content using actual magic bytes instead of trusting HTTP headers alone."""
    if not content or len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be non-empty and at most 5 MB.",
        )

    if content.startswith(b"%PDF-"):
        return "application/pdf", ".pdf"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Unsupported or invalid file signature (declared {declared_mime}). Allowed: PDF, JPG, PNG.",
    )


def _extract_pdf_text_fallback(content: bytes) -> Dict[str, Dict[str, Any]]:
    """Best-effort local PDF text extraction when Gemini is not configured. Marked yellow for confirmation."""
    try:
        reader = PdfReader(io.BytesIO(content))
        raw = "\n".join(page.extract_text() or "" for page in reader.pages[:3])
    except Exception:
        return {}

    text = normalize_indic_digits(raw)
    if not text.strip():
        return {}

    found: Dict[str, Dict[str, Any]] = {}
    dob_match = re.search(r"\b(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}|\d{4}-\d{2}-\d{2})\b", text)
    if dob_match:
        val, err = clean_field("dob", dob_match.group(1))
        if val and not err:
            found["dob"] = {"value": val, "confidence": 0.65}

    pct_match = re.search(r"(?:percentage|marks|aggregate)\s*[:\-]?\s*(\d{2}(?:\.\d+)?)\s*%?", text, re.I)
    if pct_match:
        val, err = clean_field("percentage", pct_match.group(1))
        if val and not err:
            found["percentage"] = {"value": val, "confidence": 0.65}

    year_match = re.search(r"(?:year|passed|passing)\s*[:\-]?\s*(19[89]\d|20[0-2]\d)", text, re.I)
    if year_match:
        val, err = clean_field("passing_year", year_match.group(1))
        if val and not err:
            found["passing_year"] = {"value": val, "confidence": 0.65}

    for board in ("CBSE", "ICSE", "WBBSE", "WBCHSE", "UPMSP", "BSEB", "RBSE", "MPBSE", "MSBSHSE"):
        if re.search(rf"\b{board}\b", text, re.I):
            found["board"] = {"value": board, "confidence": 0.7}
            break

    return found


def build_ocr_review_fields(
    raw_result: Dict[str, Any],
    existing_profile: Dict[str, Any],
    force_yellow: bool = False,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Preserves prototype conflict-protection: never silently overwrites verified/manual profile values."""
    extracted_fields: List[Dict[str, Any]] = []
    field_status = existing_profile.get("field_status") or {}

    ambiguous_map: Dict[str, Dict[str, Any]] = {
        item.get("field"): item
        for item in (raw_result.get("ambiguous") or [])
        if isinstance(item, dict) and item.get("field")
    }

    model_fields = raw_result.get("fields") if isinstance(raw_result.get("fields"), dict) else {}
    seen_fields = set()

    for field, item in model_fields.items():
        if not isinstance(item, dict) or field in ambiguous_map:
            continue
        cleaned, err = clean_field(field, item.get("value"))
        if err or not cleaned:
            continue
        try:
            confidence = float(item.get("confidence", 0))
        except (TypeError, ValueError):
            confidence = 0.0

        existing_val = existing_profile.get(field)
        existing_stat = field_status.get(field)
        conflict = bool(
            existing_val
            and existing_stat != "needs_review"
            and str(existing_val).strip().casefold() != cleaned.strip().casefold()
        )

        if conflict:
            status_color = "yellow"
            reason = f"Differs from saved profile value '{existing_val}'."
        elif force_yellow or confidence < 0.80:
            status_color = "yellow"
            reason = "Lower confidence; please confirm before saving."
        else:
            status_color = "green"
            reason = "High-confidence match."

        seen_fields.add(field)
        extracted_fields.append(
            {
                "field": field,
                "value": cleaned,
                "confidence": round(confidence, 2),
                "status": status_color,
                "existing_value": existing_val,
                "conflict": conflict,
                "options": [],
                "reason": reason,
            }
        )

    for field, item in ambiguous_map.items():
        seen_fields.add(field)
        options = [str(opt)[:60] for opt in (item.get("options") or [])[:4]]
        extracted_fields.append(
            {
                "field": field,
                "value": "",
                "confidence": 0.0,
                "status": "yellow",
                "existing_value": existing_profile.get(field),
                "conflict": False,
                "options": options,
                "reason": "Ambiguous value; please choose an option.",
            }
        )

    missing_fields = [
        f
        for f in REQUIRED_PROFILE_FIELDS
        if not existing_profile.get(f) and f not in seen_fields
    ]
    for f in missing_fields:
        if f in ("full_name", "father_name", "mother_name", "dob", "board", "passing_year", "percentage"):
            extracted_fields.append(
                {
                    "field": f,
                    "value": None,
                    "confidence": 0.0,
                    "status": "red",
                    "existing_value": None,
                    "conflict": False,
                    "options": [],
                    "reason": "Not found in document or profile.",
                }
            )

    return extracted_fields, missing_fields


async def run_document_ocr(
    settings: Settings,
    document_id: str,
    document_type: str,
    file_bytes: bytes,
    mime_type: str,
    existing_profile: Dict[str, Any],
) -> Dict[str, Any]:
    if settings.gemini_ready:
        raw = await read_document_with_gemini(settings, file_bytes, mime_type)
        if raw and "_error" not in raw:
            fields, missing = build_ocr_review_fields(raw, existing_profile, force_yellow=False)
            return {
                "document_id": document_id,
                "document_type": document_type,
                "ai_configured": True,
                "is_fallback": False,
                "message": "Document analysed. Review Green/Yellow/Red fields before saving.",
                "fields": fields,
                "missing_fields": missing,
            }

    # Non-AI fallback for selectable-text PDFs; images require Gemini Vision
    fallback_fields = _extract_pdf_text_fallback(file_bytes) if mime_type == "application/pdf" else {}
    fields, missing = build_ocr_review_fields(
        {"fields": fallback_fields, "ambiguous": []},
        existing_profile,
        force_yellow=True,
    )
    msg = (
        "Gemini API key is not configured. Extracted basic text from PDF for confirmation; image OCR requires GEMINI_API_KEY."
        if mime_type == "application/pdf"
        else "Gemini API key is not configured for image OCR. Set GEMINI_API_KEY in backend/.env or enter fields manually."
    )
    return {
        "document_id": document_id,
        "document_type": document_type,
        "ai_configured": settings.gemini_ready,
        "is_fallback": True,
        "message": msg,
        "fields": fields,
        "missing_fields": missing,
    }
