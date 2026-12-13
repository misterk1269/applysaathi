from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings, get_settings
from app.dependencies import AuthenticatedUser, get_current_user
from app.schemas.models import ChatRequest, ChatResponse, ReviewRequest
from app.services.llm_service import chat_with_assistant, second_look_review
from app.services.supabase_service import SupabaseUserClient
from app.services.validation_service import (
    REQUIRED_PROFILE_FIELDS,
    clean_field,
    review_application,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


# (title/organization mein ye words mile) -> (user ke message mein ye words aaye toh wahi job)
_JOB_ALIASES = [
    (("police", "constable"), ["police", "pulis", "पुलिस", "पुलिश", "পুলিশ", "constable", "कांस्टेबल", "wbp", "wbprb"]),
    (("ssc", "cgl"), ["ssc", "cgl", "graduate level", "स्टाफ सिलेक्शन"]),
    (("railway", "group d"), ["railway", "rail", "rrb", "group d", "रेलवे", "রেলওয়ে"]),
    (("gramin dak", "gds", "india post"), ["gds", "dak sevak", "india post", "post office", "डाक", "ডাক"]),
]

# Ye words har job ke title mein aate hain, isliye match ke liye ginti nahi hote
_STOP_WORDS = {
    "recruitment", "examination", "board", "department", "commission", "assistant",
    "combined", "level", "staff", "selection", "demo", "india",
}

# "kitne exams hain / sab jobs dikhao" jaise sawal
_LIST_INTENT = [
    "how many", "list of", "list all", "all jobs", "all exams", "all the jobs", "all the exams",
    "which exams", "which jobs", "what exams", "what jobs", "available jobs", "available exams",
    "show jobs", "show me jobs", "show exams", "give me jobs", "other exam", "other jobs",
    "kitne", "kaun kaun", "sab jobs", "sare exam", "saari job", "sarkari naukri",
    "कितने", "कौन-कौन", "कौन कौन", "सभी जॉब", "सभी परीक्षा", "सरकारी नौकरी", "চাকরির তালিকা",
]


def _match_job(message: str, jobs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Message mein jis exam ka naam hai, sirf wahi job(s) wapas deta hai."""
    msg = message.lower()
    scored = []
    for job in jobs:
        text = f"{job.get('title', '')} {job.get('organization', '')}".lower()
        score = 0
        for triggers, aliases in _JOB_ALIASES:
            if any(t in text for t in triggers):
                score += sum(1 for a in aliases if a in msg)
        for word in text.replace("[demo]", " ").replace("(", " ").replace(")", " ").split():
            if len(word) >= 5 and word not in _STOP_WORDS and word in msg:
                score += 1
        if score:
            scored.append((score, job))
    if not scored:
        return []
    scored.sort(key=lambda x: x[0], reverse=True)
    top = scored[0][0]
    return [j for s, j in scored if s == top][:3]


def _wants_job_list(message: str) -> bool:
    msg = message.lower()
    return any(p in msg for p in _LIST_INTENT)


def _to_card(job: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(job.get("id")),
        "title": job.get("title"),
        "organization": job.get("organization"),
        "last_date": job.get("last_date"),
        "qualification": job.get("qualification"),
    }


def _prompts(lang: str) -> List[str]:
    if lang == "hi":
        return [
            "मेरी प्रोफ़ाइल में क्या-क्या जानकारी बाकी है?",
            "OBC-NCL और General में क्या अंतर है?",
            "इस फॉर्म के लिए कौन से दस्तावेज़ लगेंगे?",
        ]
    return [
        "Which details are missing from my profile?",
        "What is the difference between OBC-NCL and OBC?",
        "Which documents do I need for this job?",
    ]


@router.post("/chat", response_model=ChatResponse)
async def ai_chat(
    body: ChatRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    profile = (await client.get_profile(user.id)) or {}
    job = await client.get_job(body.job_id) if body.job_id else None

    try:
        all_jobs = await client.list_jobs()
    except HTTPException:
        all_jobs = []

    specific = _match_job(body.message, all_jobs)
    job_cards: List[Dict[str, Any]] = []

    if specific:
        # Message mein exam ka naam hai: wahi job use hogi (dropdown wali ko override karke)
        job_cards = [_to_card(j) for j in specific]
        if len(specific) == 1:
            job = specific[0]
    elif _wants_job_list(body.message) and all_jobs:
        # Seedha jawab, saari jobs ke cards ke saath
        job_cards = [_to_card(j) for j in all_jobs]
        titles = "\n".join(f"{i + 1}. {j.get('title')}" for i, j in enumerate(all_jobs))
        if body.lang == "hi":
            text = f"अभी मेरे पास {len(all_jobs)} परीक्षाएँ हैं:\n{titles}\nनीचे कार्ड से किसी पर भी क्लिक करें।"
        else:
            text = f"I currently have {len(all_jobs)} exams:\n{titles}\nTap any card below to continue."
        return ChatResponse(
            ai_configured=settings.gemini_ready,
            is_fallback=False,
            answer=text,
            pending_field=body.pending_field,
            suggested_prompts=_prompts(body.lang),
            job_cards=job_cards,
        )

    # Chatbot ko documents aur applications bhi pata hon; inke na milne par chat band na ho
    try:
        documents = sorted({d["document_type"] for d in await client.list_documents(user.id)})
    except Exception:
        documents = []
    try:
        applications = [
            f"{(a.get('jobs') or {}).get('title') or a.get('job_id')}: {a.get('status')}"
            for a in (await client.list_applications(user.id))[:5]
        ]
    except Exception:
        applications = []

    ai_configured, is_fallback, result = await chat_with_assistant(
        settings=settings,
        message=body.message,
        lang=body.lang,
        profile=profile,
        job=job,
        pending_field=body.pending_field,
        history=body.history,
        documents=documents,
        applications=applications,
    )

    extracted_clean: Dict[str, Any] = {}
    needs_confirmation: List[Dict[str, Any]] = []
    ambiguous_out: List[Dict[str, Any]] = []

    ambiguous_fields = {
        item.get("field"): item
        for item in (result.get("ambiguous") or [])
        if isinstance(item, dict) and item.get("field")
    }

    raw_fields = result.get("fields") if isinstance(result.get("fields"), dict) else {}
    for field, item in raw_fields.items():
        if not isinstance(item, dict) or field in ambiguous_fields:
            continue
        cleaned, err = clean_field(field, item.get("value"))
        if err or not cleaned:
            continue
        if str(profile.get(field) or "").strip().casefold() == cleaned.strip().casefold():
            continue  # pehle se profile mein hai
        try:
            confidence = float(item.get("confidence", 0))
        except (TypeError, ValueError):
            confidence = 0.0

        if confidence >= 0.80 and not is_fallback:
            extracted_clean[field] = cleaned
        else:
            needs_confirmation.append(
                {"field": field, "value": cleaned, "confidence": round(confidence, 2)}
            )

    for field, item in ambiguous_fields.items():
        ambiguous_out.append(
            {
                "field": field,
                "options": [str(o)[:60] for o in (item.get("options") or [])[:4]],
            }
        )

    skipped = [
        f for f in (result.get("skip") or []) if f == "email"
    ]
    next_pending = next(
        (
            f
            for f in REQUIRED_PROFILE_FIELDS
            if not profile.get(f) and f not in extracted_clean
        ),
        None,
    )

    answer_text = str(result.get("answer") or "").strip()
    if not answer_text:
        answer_text = (
            "जानकारी मिल गई है।"
            if body.lang == "hi"
            else "I have processed your message."
        )

    return ChatResponse(
        ai_configured=ai_configured,
        is_fallback=is_fallback,
        answer=answer_text,
        extracted_fields=extracted_clean,
        needs_confirmation=needs_confirmation,
        ambiguous=ambiguous_out,
        skipped_fields=skipped,
        pending_field=body.pending_field if result.get("help") and not extracted_clean else next_pending,
        suggested_prompts=_prompts(body.lang),
        job_cards=job_cards,
    )


@router.post("/review")
async def ai_review_application(
    body: ReviewRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    client = SupabaseUserClient(settings, user.access_token)
    profile = (await client.get_profile(user.id)) or {}
    issues = review_application(body.data, profile, require_photo_signature=True)

    ai_used = False
    if settings.gemini_ready:
        ai_res = await second_look_review(settings, body.data)
        if ai_res and "_error" not in ai_res:
            ai_used = True
            for item in (ai_res.get("issues") or [])[:6]:
                if isinstance(item, dict) and item.get("msg"):
                    issues.append(
                        {
                            "sev": "warn",
                            "field": str(item.get("field") or "general")[:40],
                            "msg": f"AI review: {str(item.get('msg'))[:140]}",
                        }
                    )

    has_errors = any(i["sev"] == "error" for i in issues)
    return {
        "ok": not has_errors,
        "issues": issues,
        "ai_configured": settings.gemini_ready,
        "ai_used": ai_used,
    }