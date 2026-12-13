from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


FieldStatusValue = Literal["verified", "manual", "saved", "needs_review", "skipped", "missing"]


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    mobile_number: Optional[str] = None
    preferred_language: Optional[Literal["en", "hi"]] = None
    father_name: Optional[str] = None
    mother_name: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    category: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    district: Optional[str] = None
    pincode: Optional[str] = None
    qualification: Optional[str] = None
    board: Optional[str] = None
    passing_year: Optional[str] = None
    percentage: Optional[str] = None
    field_status: Optional[Dict[str, str]] = None
    onboarding_completed: Optional[bool] = None
    consent_accepted: Optional[bool] = None


class ProfileResponse(BaseModel):
    id: str
    full_name: Optional[str] = None
    mobile_number: Optional[str] = None
    preferred_language: str = "en"
    father_name: Optional[str] = None
    mother_name: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    category: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    district: Optional[str] = None
    pincode: Optional[str] = None
    qualification: Optional[str] = None
    board: Optional[str] = None
    passing_year: Optional[str] = None
    percentage: Optional[str] = None
    field_status: Dict[str, str] = Field(default_factory=dict)
    onboarding_completed: bool = False
    consent_accepted_at: Optional[str] = None
    completion_percent: int = 0
    missing_fields: List[str] = Field(default_factory=list)
    needs_review_fields: List[str] = Field(default_factory=list)
    schema_migration_needed: bool = False


class OcrExtractedField(BaseModel):
    field: str
    value: Any
    confidence: float = 0.0
    status: Literal["green", "yellow", "red"]
    existing_value: Optional[Any] = None
    conflict: bool = False
    options: List[str] = Field(default_factory=list)
    reason: Optional[str] = None


class OcrResultResponse(BaseModel):
    document_id: str
    document_type: str
    ai_configured: bool
    is_fallback: bool = False
    message: str
    fields: List[OcrExtractedField] = Field(default_factory=list)
    missing_fields: List[str] = Field(default_factory=list)


class ConfirmOcrRequest(BaseModel):
    approved_fields: Dict[str, Any] = Field(default_factory=dict)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    lang: Literal["en", "hi"] = "en"
    job_id: Optional[str] = None
    pending_field: Optional[str] = None
    history: List[Dict[str, str]] = Field(default_factory=list)


class ChatResponse(BaseModel):
    ai_configured: bool
    is_fallback: bool = False
    answer: str
    extracted_fields: Dict[str, Any] = Field(default_factory=dict)
    needs_confirmation: List[Dict[str, Any]] = Field(default_factory=list)
    ambiguous: List[Dict[str, Any]] = Field(default_factory=list)
    skipped_fields: List[str] = Field(default_factory=list)
    pending_field: Optional[str] = None
    suggested_prompts: List[str] = Field(default_factory=list)
    job_cards: List[Dict[str, Any]] = Field(default_factory=list)


class ReviewRequest(BaseModel):
    job_id: Optional[str] = None
    data: Dict[str, Any] = Field(default_factory=dict)
    lang: Literal["en", "hi"] = "en"


class ApplicationCreateRequest(BaseModel):
    job_id: str
    status: Literal["draft", "in_progress", "reviewed", "submitted_demo"] = "draft"
    application_data: Dict[str, Any] = Field(default_factory=dict)


class ApplicationUpdateRequest(BaseModel):
    status: Optional[Literal["draft", "in_progress", "reviewed", "submitted_demo"]] = None
    application_data: Optional[Dict[str, Any]] = None