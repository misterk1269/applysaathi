from __future__ import annotations

import datetime
import re
from typing import Any, Dict, List, Optional

from app.services.validation_service import parse_dob

QUALIFICATION_RANK = {
    "Class 10": 1,
    "Class 12": 2,
    "Graduate": 3,
}


def normalize_qualification(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    low = raw.lower()
    if any(k in low for k in ("graduat", "bachelor", "degree", "b.a", "b.sc", "b.com", "b.tech")):
        return "Graduate"
    if any(k in low for k in ("12", "higher secondary", "hs", "intermediate")):
        return "Class 12"
    if any(k in low for k in ("10", "madhyamik", "matric")):
        return "Class 10"
    return None


def parse_age_bounds(job: Dict[str, Any]) -> tuple[Optional[int], Optional[int]]:
    if job.get("min_age") is not None and job.get("max_age") is not None:
        return int(job["min_age"]), int(job["max_age"])
    age_text = str(job.get("age_limit") or "")
    m = re.search(r"(\d{2})\s*[-–to]+\s*(\d{2})", age_text)
    if m:
        return int(m.group(1)), int(m.group(2))
    return None, None


def calculate_age_on(dob_iso: str, cutoff: datetime.date) -> int:
    born = datetime.date.fromisoformat(dob_iso)
    years = cutoff.year - born.year
    if (cutoff.month, cutoff.day) < (born.month, born.day):
        years -= 1
    return years


def evaluate_eligibility(
    profile: Dict[str, Any],
    job: Dict[str, Any],
    lang: str = "en",
) -> Dict[str, Any]:
    """Deterministic eligibility engine. Never invents official relaxations or rules."""
    missing_fields: List[str] = []
    uncertain_items: List[str] = []
    checks: List[Dict[str, Any]] = []

    dob_raw = profile.get("dob")
    dob_iso = parse_dob(str(dob_raw)) if dob_raw else None
    if not dob_iso:
        missing_fields.append("dob")

    qual_raw = profile.get("qualification")
    user_qual = normalize_qualification(qual_raw)
    if not user_qual:
        missing_fields.append("qualification")

    category = profile.get("category")
    if not category:
        missing_fields.append("category")

    field_status = profile.get("field_status") or {}
    for key in ("dob", "qualification", "category"):
        if profile.get(key) and field_status.get(key) == "needs_review":
            uncertain_items.append(
                f"{key} is marked 'needs confirmation' in your profile."
                if lang == "en"
                else f"प्रोफ़ाइल में {key} की पुष्टि बाकी है।"
            )

    # 1. Qualification check
    req_qual = normalize_qualification(job.get("qualification"))
    if not req_qual:
        checks.append(
            {
                "criterion": "qualification",
                "status": "uncertain",
                "detail": (
                    f"Required qualification '{job.get('qualification') or 'Not specified'}' could not be mapped automatically; verify the official notice."
                    if lang == "en"
                    else f"ज़रूरी योग्यता '{job.get('qualification') or 'उल्लिखित नहीं'}' अपने आप जाँची नहीं जा सकी; आधिकारिक नोटिस देखें।"
                ),
            }
        )
    elif not user_qual:
        checks.append(
            {
                "criterion": "qualification",
                "status": "missing",
                "detail": (
                    "Add your highest qualification to check eligibility."
                    if lang == "en"
                    else "पात्रता जाँचने के लिए अपनी योग्यता जोड़ें।"
                ),
            }
        )
    else:
        ok = QUALIFICATION_RANK[user_qual] >= QUALIFICATION_RANK[req_qual]
        checks.append(
            {
                "criterion": "qualification",
                "status": "pass" if ok else "fail",
                "detail": (
                    f"Requires {req_qual}; your profile has {user_qual}."
                    if lang == "en"
                    else f"ज़रूरी योग्यता: {req_qual}; आपकी प्रोफ़ाइल में: {user_qual}।"
                ),
            }
        )

    # 2. Age + verified relaxation check
    min_age, max_age = parse_age_bounds(job)
    cutoff_raw = job.get("age_cutoff_date")
    cutoff_date: datetime.date
    cutoff_estimated = False
    if cutoff_raw:
        cutoff_date = datetime.date.fromisoformat(str(cutoff_raw)[:10])
    else:
        cutoff_date = datetime.date.today()
        cutoff_estimated = True
        uncertain_items.append(
            "Age cutoff date is not specified in job metadata; calculated as of today."
            if lang == "en"
            else "नौकरी में आयु गणना की तारीख दर्ज नहीं है; आज की तारीख से गणना की गई है।"
        )

    relaxation_map = job.get("category_relaxation") or {}
    relax_years = 0
    if category and isinstance(relaxation_map, dict) and relaxation_map:
        if category in relaxation_map:
            relax_years = int(relaxation_map[category] or 0)
        elif category.startswith("OBC") and "OBC" in relaxation_map:
            relax_years = int(relaxation_map["OBC"] or 0)
    elif category and category != "General":
        uncertain_items.append(
            "Category age relaxation rules are not stored for this listing; check the official advertisement."
            if lang == "en"
            else "इस नौकरी के लिए श्रेणी आयु छूट के नियम डेटाबेस में नहीं हैं; आधिकारिक विज्ञापन देखें।"
        )

    if min_age is None or max_age is None:
        checks.append(
            {
                "criterion": "age",
                "status": "uncertain",
                "detail": (
                    f"Age limit '{job.get('age_limit') or 'Not specified'}' requires manual verification."
                    if lang == "en"
                    else f"आयु सीमा '{job.get('age_limit') or 'उल्लिखित नहीं'}' की मैन्युअल जाँच ज़रूरी है।"
                ),
            }
        )
    elif not dob_iso:
        checks.append(
            {
                "criterion": "age",
                "status": "missing",
                "detail": (
                    "Add your Date of Birth to calculate age eligibility."
                    if lang == "en"
                    else "आयु जाँचने के लिए जन्म तिथि जोड़ें।"
                ),
            }
        )
    else:
        age = calculate_age_on(dob_iso, cutoff_date)
        effective_max = max_age + relax_years
        in_range = min_age <= age <= effective_max
        note = (
            f"Age on {cutoff_date.isoformat()}: {age} years (allowed {min_age}–{effective_max}"
            + (f", includes +{relax_years} yrs {category} relaxation" if relax_years else "")
            + ")."
            if lang == "en"
            else f"{cutoff_date.isoformat()} को आयु: {age} वर्ष (सीमा {min_age}–{effective_max}"
            + (f", {category} छूट +{relax_years} वर्ष शामिल" if relax_years else "")
            + ")।"
        )
        checks.append(
            {
                "criterion": "age",
                "status": "uncertain" if (cutoff_estimated and in_range) else ("pass" if in_range else "fail"),
                "detail": note,
            }
        )

    statuses = {c["status"] for c in checks}
    if "fail" in statuses:
        overall = "not_eligible"
    elif missing_fields or "missing" in statuses or "uncertain" in statuses or uncertain_items:
        overall = "needs_verification"
    else:
        overall = "eligible"

    return {
        "overall_status": overall,
        "checks": checks,
        "missing_fields": missing_fields,
        "uncertain_items": uncertain_items,
        "disclaimer": (
            "Advisory check based on saved profile and stored job metadata. Always verify the official notification before paying fees or submitting."
            if lang == "en"
            else "यह जाँच आपकी प्रोफ़ाइल और सेव नौकरी जानकारी पर आधारित है। शुल्क भरने या सबमिट करने से पहले हमेशा आधिकारिक विज्ञापन अवश्य पढ़ें।"
        ),
    }
