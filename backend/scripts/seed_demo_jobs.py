"""
Standalone DEMO job seeder for local testing.

Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env.
Never runs automatically in production. All seeded rows are clearly marked [DEMO].

Usage (from backend/):
  python scripts/seed_demo_jobs.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.config import get_settings  # noqa: E402

DEMO_JOBS = [
    {
        "title": "[DEMO] West Bengal Police Constable Recruitment",
        "organization": "West Bengal Police Recruitment Board (Demo)",
        "qualification": "Class 10",
        "age_limit": "18-27 years",
        "application_link": "/mock-portal?exam=wbp",
        "last_date": "2027-04-30",
        "min_age": 18,
        "max_age": 27,
        "age_cutoff_date": "2027-01-01",
        "category_relaxation": {"OBC": 3, "OBC-A": 3, "OBC-B": 3, "SC": 5, "ST": 5},
        "required_documents": ["marksheet", "photo", "signature"],
        "summary_en": "Demo recruitment notice for Class 10 (Madhyamik) passed candidates. Use for testing ApplySaathi guided filling and mock portal autofill.",
        "summary_hi": "10वीं (माध्यमिक) पास उम्मीदवारों के लिए डेमो भर्ती सूचना। ApplySaathi गाइडेड फॉर्म और मॉक पोर्टल ऑटोफिल टेस्ट करने के लिए।",
        "source_name": "ApplySaathi Local Demo Dataset",
        "last_verified_at": "2026-12-12",
        "is_demo": True,
    },
    {
        "title": "[DEMO] SSC Combined Graduate Level (CGL) Examination",
        "organization": "Staff Selection Commission (Demo)",
        "qualification": "Graduate",
        "age_limit": "18-27 years",
        "application_link": "/mock-portal?exam=ssc",
        "last_date": "2027-04-30",
        "min_age": 18,
        "max_age": 27,
        "age_cutoff_date": "2027-01-01",
        "category_relaxation": {"OBC": 3, "OBC-NCL": 3, "SC": 5, "ST": 5},
        "required_documents": ["marksheet", "photo", "signature"],
        "summary_en": "Demo graduate-level central examination notice. Suitable for testing eligibility checks, OBC-NCL handling, and mock portal autofill.",
        "summary_hi": "स्नातक स्तर की केंद्रीय परीक्षा का डेमो नोटिस। पात्रता जाँच, OBC-NCL और मॉक पोर्टल ऑटोफिल टेस्ट करने के लिए।",
        "source_name": "ApplySaathi Local Demo Dataset",
        "last_verified_at": "2026-12-12",
        "is_demo": True,
    },
    {
        "title": "[DEMO] Railway Group D Track Maintainer & Assistant",
        "organization": "Railway Recruitment Board (Demo)",
        "qualification": "Class 10",
        "age_limit": "18-33 years",
        "application_link": "/mock-portal?exam=wbp",
        "last_date": "2027-05-15",
        "min_age": 18,
        "max_age": 33,
        "age_cutoff_date": "2027-01-01",
        "category_relaxation": {"OBC": 3, "OBC-NCL": 3, "SC": 5, "ST": 5},
        "required_documents": ["marksheet", "photo", "signature"],
        "summary_en": "Demo Class 10 railway recruitment listing with higher upper age bracket for eligibility comparison.",
        "summary_hi": "पात्रता तुलना के लिए 10वीं पास रेलवे भर्ती का डेमो उदाहरण।",
        "source_name": "ApplySaathi Local Demo Dataset",
        "last_verified_at": "2026-12-12",
        "is_demo": True,
    },
    {
        "title": "[DEMO] India Post Gramin Dak Sevak (GDS)",
        "organization": "Department of Posts (Demo)",
        "qualification": "Class 10",
        "age_limit": "18-40 years",
        "application_link": "/mock-portal?exam=wbp",
        "last_date": "2027-06-20",
        "min_age": 18,
        "max_age": 40,
        "age_cutoff_date": "2027-01-01",
        "category_relaxation": {"OBC": 3, "OBC-NCL": 3, "SC": 5, "ST": 5},
        "required_documents": ["marksheet", "photo", "signature"],
        "summary_en": "Demo Class 10 postal recruitment notice highlighting marksheet percentage-based screening.",
        "summary_hi": "मार्कशीट प्रतिशत आधारित डेमो डाक भर्ती सूचना।",
        "source_name": "ApplySaathi Local Demo Dataset",
        "last_verified_at": "2026-12-12",
        "is_demo": True,
    },
]


def main() -> int:
    settings = get_settings()
    supabase_url = settings.supabase_url.rstrip("/")
    service_key = settings.supabase_service_role_key.strip() or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

    if not supabase_url or not service_key:
        print(
            "ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in backend/.env to seed jobs."
        )
        return 1

    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
    }

    existing_resp = httpx.get(
        f"{supabase_url}/rest/v1/jobs?select=title",
        headers=headers,
        timeout=15.0,
    )
    if existing_resp.status_code != 200:
        print(f"ERROR reading jobs table: HTTP {existing_resp.status_code} -> {existing_resp.text}")
        return 1

    existing_titles = {row.get("title") for row in existing_resp.json()}
    inserted = 0

    for job in DEMO_JOBS:
        if job["title"] in existing_titles:
            print(f"Skipping existing demo job: {job['title']}")
            continue

        resp = httpx.post(
            f"{supabase_url}/rest/v1/jobs",
            headers={**headers, "Prefer": "return=representation"},
            json=job,
            timeout=15.0,
        )
        if resp.status_code in (400, 404) and ("PGRST204" in resp.text or "42703" in resp.text):
            base_job = {
                k: job[k]
                for k in (
                    "title",
                    "organization",
                    "qualification",
                    "age_limit",
                    "application_link",
                    "last_date",
                )
            }
            resp = httpx.post(
                f"{supabase_url}/rest/v1/jobs",
                headers={**headers, "Prefer": "return=representation"},
                json=base_job,
                timeout=15.0,
            )

        if resp.status_code in (200, 201):
            print(f"Seeded: {job['title']}")
            inserted += 1
        else:
            print(f"Failed ({resp.status_code}) for {job['title']}: {resp.text}")

    print(f"Done. Inserted {inserted} demo job(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
