from __future__ import annotations

import datetime
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import Settings, get_settings  # noqa: E402
from app.dependencies import AuthenticatedUser, get_current_user  # noqa: E402
from app.main import app  # noqa: E402
from app.services.eligibility_service import evaluate_eligibility  # noqa: E402
from app.services.ocr_service import (  # noqa: E402
    build_ocr_review_fields,
    validate_upload_magic_bytes,
)
from app.services.validation_service import clean_field, review_application  # noqa: E402

client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "supabase_configured" in body
    assert "gemini_configured" in body


def test_protected_routes_require_auth():
    for method, path in (
        ("GET", "/api/auth/me"),
        ("GET", "/api/profile"),
        ("GET", "/api/documents"),
        ("GET", "/api/jobs"),
        ("GET", "/api/applications"),
    ):
        resp = client.request(method, path)
        assert resp.status_code == 401


def test_validation_preserves_prototype_and_fixes_dob():
    val, err = clean_field("full_name", "  rima   das ")
    assert err is None
    assert val == "RIMA DAS"

    dob1, err1 = clean_field("dob", "12/05/2002")
    assert err1 is None
    assert dob1 == "2002-05-12"

    dob2, err2 = clean_field("dob", "2002-05-12")
    assert err2 is None
    assert dob2 == "2002-05-12"

    mob, merr = clean_field("mobile_number", "+919876543210")
    assert merr is None
    assert mob == "9876543210"

    bad_pin, perr = clean_field("pincode", "12345")
    assert bad_pin is None
    assert perr == "pincode"


def test_review_detects_parent_name_conflict():
    data = {
        "full_name": "RIMA DAS",
        "father_name": "SUBIR DAS",
        "mother_name": "SUBIR DAS",
        "dob": "2002-05-12",
        "gender": "Female",
        "category": "OBC-A",
        "mobile_number": "9876543210",
        "address": "Salt Lake",
        "district": "Kolkata",
        "pincode": "700091",
        "qualification": "Class 10",
        "board": "WBBSE",
        "passing_year": "2018",
        "percentage": "72",
        "photo": "photo.jpg",
        "signature": "signature.jpg",
    }
    issues = review_application(data, data)
    assert any(i["sev"] == "error" and i["field"] == "mother_name" for i in issues)


def test_ocr_never_overwrites_verified_profile_without_yellow_warning():
    existing_profile = {
        "full_name": "RIMA DAS",
        "field_status": {"full_name": "manual"},
    }
    ocr_raw = {
        "fields": {
            "full_name": {"value": "REEMA DAS", "confidence": 0.95},
            "board": {"value": "WBBSE", "confidence": 0.92},
            "percentage": {"value": "74", "confidence": 0.61},
        },
        "ambiguous": [],
    }
    fields, missing = build_ocr_review_fields(ocr_raw, existing_profile)
    by_name = {f["field"]: f for f in fields}
    assert by_name["full_name"]["status"] == "yellow"
    assert by_name["full_name"]["conflict"] is True
    assert by_name["board"]["status"] == "green"
    assert by_name["percentage"]["status"] == "yellow"
    assert "father_name" in missing


def test_magic_bytes_validation():
    mime, ext = validate_upload_magic_bytes(b"%PDF-1.7\n...", "application/pdf")
    assert mime == "application/pdf"
    assert ext == ".pdf"

    mime_jpg, ext_jpg = validate_upload_magic_bytes(b"\xff\xd8\xff\xe0...", "image/jpeg")
    assert mime_jpg == "image/jpeg"
    assert ext_jpg == ".jpg"


def test_eligibility_engine_handles_relaxation_and_missing():
    job = {
        "title": "Demo Constable",
        "qualification": "Class 10",
        "min_age": 18,
        "max_age": 27,
        "age_cutoff_date": "2027-01-01",
        "category_relaxation": {"OBC-A": 3},
    }
    profile = {
        "dob": "1998-06-01",  # age 28 on 2027-01-01 -> eligible with +3 OBC-A relaxation
        "qualification": "Class 12",
        "category": "OBC-A",
        "field_status": {},
    }
    res = evaluate_eligibility(profile, job, lang="en")
    assert res["overall_status"] == "eligible"

    incomplete = evaluate_eligibility({}, job, lang="hi")
    assert incomplete["overall_status"] == "needs_verification"
    assert "dob" in incomplete["missing_fields"]


def test_profile_validate_and_gemini_fallback_with_mocked_user(monkeypatch):
    def fake_user():
        return AuthenticatedUser(
            id="11111111-1111-1111-1111-111111111111",
            phone="+919876543210",
            user_metadata={},
            access_token="fake-token",
        )

    def fake_settings():
        return Settings(
            supabase_url="https://example.supabase.co",
            supabase_publishable_key="sb_publishable_test",
            gemini_api_key="",
            llm_api_key="",
        )

    async def fake_get_profile(_self, _user_id):
        return {"id": "11111111-1111-1111-1111-111111111111", "full_name": "RIMA DAS"}

    from app.services.supabase_service import SupabaseUserClient

    monkeypatch.setattr(SupabaseUserClient, "get_profile", fake_get_profile)
    app.dependency_overrides[get_current_user] = fake_user
    app.dependency_overrides[get_settings] = fake_settings

    try:
        val_resp = client.post(
            "/api/profile/validate",
            json={"full_name": "rima das", "pincode": "700091"},
        )
        assert val_resp.status_code == 200
        assert val_resp.json()["valid"] is True
        assert val_resp.json()["cleaned"]["full_name"] == "RIMA DAS"

        chat_resp = client.post(
            "/api/ai/chat",
            json={"message": "What is domicile?", "lang": "en"},
        )
        assert chat_resp.status_code == 200
        chat_body = chat_resp.json()
        assert chat_body["ai_configured"] is False
        assert chat_body["is_fallback"] is True
        assert "Domicile" in chat_body["answer"]
    finally:
        app.dependency_overrides.clear()


def test_existing_draft_is_reused(monkeypatch):
    from app.services.supabase_service import SupabaseUserClient

    async def fake_get_job(_self, _job_id):
        return {"id": "j1"}

    async def fake_list(_self, _user_id):
        return [
            {"id": "done", "job_id": "j1", "status": "submitted_demo"},
            {"id": "open", "job_id": "j1", "status": "in_progress"},
        ]

    monkeypatch.setattr(SupabaseUserClient, "get_job", fake_get_job)
    monkeypatch.setattr(SupabaseUserClient, "list_applications", fake_list)
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id="u1", phone="", user_metadata={}, access_token="t"
    )
    app.dependency_overrides[get_settings] = lambda: Settings(
        supabase_url="https://example.supabase.co", supabase_publishable_key="test"
    )
    try:
        resp = client.post("/api/applications", json={"job_id": "j1", "status": "draft"})
        assert resp.json()["application"]["id"] == "open"
    finally:
        app.dependency_overrides.clear()


def test_account_deletion_only_touches_own_rows(monkeypatch):
    import httpx

    calls = []
    files = [[{"name": "photo_1.jpg"}], []]

    def handler(request):
        calls.append((request.method, str(request.url), request.content.decode()))
        if "/object/list/" in str(request.url):
            return httpx.Response(200, json=files.pop(0))
        return httpx.Response(200, json=[{"name": "x"}])

    real = httpx.AsyncClient
    monkeypatch.setattr(
        httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw)
    )
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id="u1", phone="", user_metadata={}, access_token="t"
    )

    def settings(key):
        app.dependency_overrides[get_settings] = lambda: Settings(
            supabase_url="https://example.supabase.co",
            supabase_publishable_key="test",
            supabase_service_role_key=key,
        )

    try:
        settings("")
        assert client.post("/api/account/delete", json={"confirm": "DELETE"}).status_code == 503
        settings("secret")
        assert client.post("/api/account/delete", json={"confirm": "no"}).status_code == 422
        assert calls == []

        assert client.post("/api/account/delete", json={"confirm": "DELETE"}).status_code == 200
        assert calls[-1][:2] == ("DELETE", "https://example.supabase.co/auth/v1/admin/users/u1")
        assert all("u1" in url or "u1" in body for _, url, body in calls)
    finally:
        app.dependency_overrides.clear()
