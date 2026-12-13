from __future__ import annotations

import datetime
import re
from typing import Any, Dict, List, Optional, Tuple

NAMES = {"full_name", "father_name", "mother_name"}
ENUM: Dict[str, List[str]] = {
    "gender": ["Male", "Female", "Other"],
    "category": ["General", "SC", "ST", "OBC", "OBC-NCL", "OBC-A", "OBC-B", "EWS"],
    "qualification": ["Class 10", "Class 12", "Graduate"],
}
TEXT = {"address", "district", "board"}
FIELDS = NAMES | set(ENUM) | TEXT | {
    "dob",
    "mobile_number",
    "email",
    "pincode",
    "passing_year",
    "percentage",
}
REQUIRED_PROFILE_FIELDS = [
    "full_name",
    "father_name",
    "mother_name",
    "dob",
    "gender",
    "category",
    "mobile_number",
    "address",
    "district",
    "pincode",
    "qualification",
    "board",
    "passing_year",
    "percentage",
]

DEVANAGARI_DIGITS = "०१२३४५६७८९"
BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯"


def normalize_indic_digits(value: str) -> str:
    for idx, ch in enumerate(DEVANAGARI_DIGITS):
        value = value.replace(ch, str(idx))
    for idx, ch in enumerate(BENGALI_DIGITS):
        value = value.replace(ch, str(idx))
    return value


def parse_dob(raw: str) -> Optional[str]:
    text = normalize_indic_digits(raw.strip())
    # ISO YYYY-MM-DD
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        try:
            d = datetime.date.fromisoformat(text)
            return d.isoformat()
        except ValueError:
            return None
    # DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
    m = re.fullmatch(r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})", text)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            return datetime.date(year, month, day).isoformat()
        except ValueError:
            return None
    return None


def normalize_mobile(raw: str) -> Optional[str]:
    digits = re.sub(r"\D", "", normalize_indic_digits(raw))
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


def clean_field(
    key: str, value: Any, reference_date: Optional[datetime.date] = None
) -> Tuple[Optional[str], Optional[str]]:
    """Preserves prototype `validate.clean()` with DD/MM/YYYY DOB support and +91 mobile normalization."""
    if key == "mobile":
        key = "mobile_number"
    if key not in FIELDS or value is None:
        return None, "unknown"
    text = str(value).strip()
    if not text:
        return None, key

    if key in NAMES:
        cleaned = re.sub(r"\s+", " ", text).upper()
        return (
            (cleaned, None)
            if re.fullmatch(r"[A-Z][A-Z .'-]{1,59}", cleaned)
            else (None, "name")
        )

    if key == "dob":
        iso_dob = parse_dob(text)
        if not iso_dob:
            return None, "dob"
        d = datetime.date.fromisoformat(iso_dob)
        ref = reference_date or datetime.date.today()
        age = (ref - d).days / 365.25
        return (iso_dob, None) if 10 <= age <= 80 else (None, "dob")

    if key == "mobile_number":
        mob = normalize_mobile(text)
        return (mob, None) if mob else (None, "mobile_number")

    if key == "pincode":
        digits = normalize_indic_digits(text)
        return (digits, None) if re.fullmatch(r"\d{6}", digits) else (None, "pincode")

    if key == "email":
        return (
            (text.lower(), None)
            if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", text)
            else (None, "email")
        )

    if key == "passing_year":
        digits = normalize_indic_digits(text)
        current_year = datetime.date.today().year + 1
        if re.fullmatch(r"(19[7-9]\d|20\d\d)", digits) and int(digits) <= current_year:
            return digits, None
        return None, "passing_year"

    if key == "percentage":
        try:
            num = float(normalize_indic_digits(text).replace("%", "").strip())
        except ValueError:
            return None, "percentage"
        return (f"{num:g}", None) if 0 < num <= 100 else (None, "percentage")

    if key in ENUM:
        lower = text.lower()
        for option in ENUM[key]:
            if option.lower() == lower:
                return option, None
        if key == "qualification":
            if any(k in lower for k in ("10", "madhyamik", "matric")):
                return "Class 10", None
            if any(k in lower for k in ("12", "hs", "higher secondary", "intermediate")):
                return "Class 12", None
            if any(k in lower for k in ("graduat", "bachelor", "degree", "b.a", "b.sc", "b.com", "b.tech")):
                return "Graduate", None
        return None, key

    return (text[:160], None) if text else (None, key)


def review_application(
    data: Dict[str, Any],
    profile: Dict[str, Any],
    require_photo_signature: bool = True,
) -> List[Dict[str, str]]:
    """Preserves prototype `validate.review()` deterministic consistency & completeness checks."""
    issues: List[Dict[str, str]] = []

    def add(sev: str, field: str, msg: str) -> None:
        issues.append({"sev": sev, "field": field, "msg": msg})

    for key in REQUIRED_PROFILE_FIELDS:
        val = data.get(key)
        if not val:
            add("error", key, "Missing required field")
            continue
        cleaned, err = clean_field(key, val)
        if err or not cleaned:
            add("error", key, f"Invalid format: {val}")
            continue
        profile_val = profile.get(key)
        if profile_val:
            base = clean_field(key, profile_val)[0] or str(profile_val)
            if (
                key == "category"
                and cleaned.startswith("OBC")
                and base.startswith("OBC")
                and (base == "OBC" or base == cleaned)
            ):
                continue
            if str(cleaned).lower() != str(base).lower():
                add("warn", key, f"Form has '{cleaned}', saved profile has '{base}'")

    def upper(k: str) -> str:
        return str(data.get(k) or "").strip().upper()

    if upper("father_name") and upper("father_name") == upper("mother_name"):
        add("error", "mother_name", "Mother's name matches father's name")
    if upper("full_name") and upper("full_name") == upper("father_name"):
        add("warn", "father_name", "Candidate name matches father's name; please verify")

    try:
        dob_iso = parse_dob(str(data.get("dob", "")))
        if dob_iso and data.get("passing_year"):
            birth_year = int(dob_iso[:4])
            pass_year = int(str(data["passing_year"]))
            if pass_year - birth_year < 14:
                add(
                    "warn",
                    "passing_year",
                    f"Passing year {pass_year} is unusually early for birth year {birth_year}",
                )
    except (ValueError, TypeError):
        pass

    if require_photo_signature:
        if not data.get("photo"):
            add("error", "photo", "Passport photograph not attached")
        if not data.get("signature"):
            add("error", "signature", "Signature not attached")

    return issues


def compute_profile_completion(
    profile: Dict[str, Any],
) -> Tuple[int, List[str], List[str]]:
    field_status = profile.get("field_status") or {}
    missing: List[str] = []
    needs_review: List[str] = []
    filled = 0

    for key in REQUIRED_PROFILE_FIELDS:
        val = profile.get(key)
        if val is None or str(val).strip() == "":
            missing.append(key)
        else:
            filled += 1
            if field_status.get(key) == "needs_review":
                needs_review.append(key)

    percent = round((filled / len(REQUIRED_PROFILE_FIELDS)) * 100)
    return percent, missing, needs_review
