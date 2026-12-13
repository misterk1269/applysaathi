"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Pencil,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import { FIELD_LABELS } from "@/lib/i18n";
import { DOCUMENTS_CHANGED_EVENT } from "@/lib/upload-document";
import type {
  ApplicationItem,
  DocumentItem,
  EligibilityReport,
  JobItem,
  ReviewIssue,
} from "@/lib/types";

const FORM_KEYS = [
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
];

// Ek job ke liye ek hi baar draft banane ki request jaaye (effect dobara chale tab bhi)
const pendingDrafts = new Map<string, Promise<{ application: ApplicationItem }>>();

function createDraft(jobId: string) {
  let request = pendingDrafts.get(jobId);
  if (!request) {
    request = apiFetch<{ application: ApplicationItem }>("/api/applications", {
      method: "POST",
      body: JSON.stringify({ job_id: jobId, status: "in_progress" }),
    }).finally(() => pendingDrafts.delete(jobId));
    pendingDrafts.set(jobId, request);
  }
  return request;
}

export default function GuidedApplyJobPage() {
  const params = useParams<{ jobId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const applicationIdParam = searchParams.get("applicationId");
  const { lang, setLang, profile } = useAppContext();

  const [job, setJob] = useState<JobItem | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityReport | null>(null);
  const [application, setApplication] = useState<ApplicationItem | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [issues, setIssues] = useState<ReviewIssue[] | null>(null);
  const [reviewOk, setReviewOk] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [focusedField, setFocusedField] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [eligRes, docsRes] = await Promise.all([
          apiFetch<{ job: JobItem; eligibility: EligibilityReport }>(
            `/api/jobs/${params.jobId}/eligibility?lang=${lang}`,
            { method: "POST" },
          ),
          apiFetch<{ documents: DocumentItem[] }>("/api/documents"),
        ]);
        if (!active) return;
        setJob(eligRes.job);
        setEligibility(eligRes.eligibility);
        setDocs(docsRes.documents || []);

        let appRow: ApplicationItem | null = null;
        if (applicationIdParam) {
          const appRes = await apiFetch<{ application: ApplicationItem }>(
            `/api/applications/${applicationIdParam}`,
          );
          appRow = appRes.application;
        } else {
          const created = await createDraft(params.jobId);
          appRow = created.application;
        }
        if (!active || !appRow) return;
        // Submit ho chuka form edit nahi hota, uski print copy dikhao
        if (appRow.status === "submitted_demo") {
          router.replace(`/applications/${appRow.id}/view`);
          return;
        }
        setApplication(appRow);

        const seeded: Record<string, string> = {};
        for (const k of FORM_KEYS) {
          seeded[k] =
            appRow.application_data?.[k] ||
            (profile?.[k as keyof typeof profile] as string | undefined) ||
            "";
        }
        setFormData(seeded);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Could not initialize guided application.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (params.jobId) void load();
    return () => {
      active = false;
    };
  }, [params.jobId, applicationIdParam, lang, profile, router]);

  // Chat ke "+" se upload hone par photo/signature status turant update ho
  useEffect(() => {
    function reload() {
      apiFetch<{ documents: DocumentItem[] }>("/api/documents")
        .then((res) => setDocs(res.documents || []))
        .catch(() => {});
    }
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(DOCUMENTS_CHANGED_EVENT, reload);
  }, []);

  const docTypes = new Set(docs.map((d) => d.document_type));
  const hasPhoto = docTypes.has("photo");
  const hasSignature = docTypes.has("signature");

  async function saveDraft(nextStatus = "in_progress") {
    if (!application) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ application: ApplicationItem }>(
        `/api/applications/${application.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: nextStatus,
            application_data: formData,
          }),
        },
      );
      setApplication(res.application);
      // Stage safe reviewed autofill payload for local mock portal & Chrome extension bridge
      const payload = {
        applicationId: res.application.id,
        jobId: params.jobId,
        jobTitle: job?.title || "",
        data: formData,
      };
      localStorage.setItem("as_autofill_payload", JSON.stringify(payload));
      window.postMessage(
        { type: "APPLYSAATHI_STAGE_AUTOFILL", payload },
        window.location.origin,
      );
      setStatusMsg(
        lang === "hi"
          ? "ड्राफ्ट सेव हो गया और मॉक पोर्टल ऑटोफिल के लिए तैयार है।"
          : "Draft saved and staged for Mock Portal / Chrome Extension autofill.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save draft.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function runPreSubmitReview() {
    setErrorMsg(null);
    const res = await apiFetch<{
      ok: boolean;
      issues: ReviewIssue[];
    }>("/api/ai/review", {
      method: "POST",
      body: JSON.stringify({
        job_id: params.jobId,
        lang,
        data: {
          ...formData,
          photo: hasPhoto ? "photo.jpg" : "",
          signature: hasSignature ? "signature.jpg" : "",
        },
      }),
    });
    setIssues(res.issues || []);
    setReviewOk(res.ok);
    if (res.ok) {
      await saveDraft("reviewed");
    }
  }

  function jumpToField(field: string) {
    const el = document.getElementById(`app-${field}`) as HTMLInputElement | null;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
    }
  }

  // Chat mein bataayi hui details form mein bhar do (profile mein save nahi hoti, Save Draft karna hoga)
  function fillFromChat(fields: Record<string, unknown>) {
    const filled = Object.entries(fields).filter(([k]) => FORM_KEYS.includes(k));
    if (filled.length > 0) {
      setFormData((prev) => ({
        ...prev,
        ...Object.fromEntries(filled.map(([k, v]) => [k, String(v)])),
      }));
    }
    return filled.map(([k]) => k);
  }

  const labels = FIELD_LABELS[lang];
  const examQuery =
    job?.title?.toLowerCase().includes("ssc") ? "ssc" : "wbp";

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
      assistant={{ jobId: params.jobId, focusedField, onFields: fillFromChat }}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              {lang === "hi"
                ? "गाइडेड आवेदन सहायक"
                : "Guided Application Assistant"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {job?.title || "Selected Job"}
            </p>
          </div>
          {application && (
            <StatusBadge variant="blue" label={`Status: ${application.status}`} />
          )}
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <SkeletonCard lines={6} />
        ) : (
          <>
            {/* Eligibility Snapshot */}
            {eligibility && (
              <section className="rounded-2xl border border-line bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">
                    {lang === "hi" ? "पात्रता स्थिति:" : "Eligibility Check:"}
                  </span>
                  <StatusBadge
                    variant={
                      eligibility.overall_status === "eligible"
                        ? "green"
                        : eligibility.overall_status === "not_eligible"
                          ? "red"
                          : "yellow"
                    }
                    label={eligibility.overall_status}
                  />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {eligibility.disclaimer}
                </p>
              </section>
            )}

            {/* Fields Review & Edit */}
            <section className="rounded-2xl border border-line bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <h2 className="text-base font-bold text-ink">
                  {lang === "hi"
                    ? "आवेदन फ़ील्ड की जाँच और संपादन"
                    : "Review & Edit Application Fields"}
                </h2>
                <div className="flex gap-2">
                  <StatusBadge
                    variant={hasPhoto ? "green" : "red"}
                    label={hasPhoto ? "Photo Ready" : "Photo Missing"}
                  />
                  <StatusBadge
                    variant={hasSignature ? "green" : "red"}
                    label={hasSignature ? "Signature Ready" : "Signature Missing"}
                  />
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {FORM_KEYS.map((key) => {
                  const val = formData[key] || "";
                  const st = profile?.field_status?.[key];
                  return (
                    <div key={key} className="grid gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`app-${key}`}
                          className="text-xs font-bold text-ink"
                        >
                          {labels[key] || key}
                        </label>
                        {!val ? (
                          <StatusBadge
                            variant="red"
                            label={lang === "hi" ? "अनुपस्थित" : "Missing"}
                          />
                        ) : st === "needs_review" ? (
                          <StatusBadge
                            variant="yellow"
                            label={lang === "hi" ? "पुष्टि करें" : "Needs confirmation"}
                          />
                        ) : (
                          <StatusBadge
                            variant="green"
                            label={lang === "hi" ? "तैयार" : "Ready"}
                          />
                        )}
                      </div>
                      <input
                        id={`app-${key}`}
                        type="text"
                        value={val}
                        onFocus={() => setFocusedField(key)}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        className="h-10 rounded-xl border border-line px-3 text-sm text-ink focus:border-accent focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveDraft("in_progress")}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-slate-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{lang === "hi" ? "ड्राफ्ट सेव करें" : "Save Draft"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void runPreSubmitReview()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-2"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {lang === "hi"
                      ? "फाइनल समीक्षा जाँच (AI + नियम)"
                      : "Run Pre-Submission Review"}
                  </span>
                </button>

                <Link
                  href={`/mock-portal?exam=${examQuery}&applicationId=${application?.id || ""}`}
                  onClick={() => {
                    localStorage.setItem(
                      "as_autofill_payload",
                      JSON.stringify({
                        applicationId: application?.id,
                        jobId: params.jobId,
                        jobTitle: job?.title || "",
                        data: formData,
                      }),
                    );
                    void saveDraft(reviewOk ? "reviewed" : "in_progress");
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ok px-5 text-sm font-semibold text-white hover:bg-[#0a7556]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {lang === "hi"
                      ? "मॉक पोर्टल खोलें और ऑटोफिल करें"
                      : "Open Mock Portal & Autofill"}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>

            {/* Review Issues */}
            {issues !== null && (
              <section className="rounded-2xl border border-line bg-white p-5 shadow-xs">
                <h3 className="text-base font-bold text-ink">
                  {lang === "hi" ? "समीक्षा परिणाम" : "Pre-Submission Review Result"}
                </h3>
                {issues.length === 0 ? (
                  <p className="mt-2 text-sm font-semibold text-ok">
                    {lang === "hi"
                      ? "कोई त्रुटि नहीं मिली! अब आप मॉक पोर्टल खोलकर स्वयं समीक्षा व सबमिट कर सकते हैं।"
                      : "No errors found. You can open the mock portal, review every field, and submit manually."}
                  </p>
                ) : (
                  <>
                    <ul className="mt-3 space-y-2 text-sm">
                      {issues.map((issue, idx) => (
                        <li
                          key={idx}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                            issue.sev === "error"
                              ? "border-rose-200 bg-rose-50 text-rose-900"
                              : "border-amber-200 bg-amber-50 text-amber-900"
                          }`}
                        >
                          <span>
                            <strong className="uppercase">{issue.sev}</strong> ·{" "}
                            <span>{labels[issue.field] || issue.field}</span>:{" "}
                            {issue.msg}
                          </span>
                          {FORM_KEYS.includes(issue.field) && (
                            <button
                              type="button"
                              onClick={() => jumpToField(issue.field)}
                              className="inline-flex items-center gap-1 rounded-lg border border-current px-2.5 py-1 text-xs font-semibold hover:bg-white/60"
                            >
                              <Pencil className="h-3 w-3" />
                              {lang === "hi" ? "ठीक करें" : "Fix"}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-muted">
                      {lang === "hi"
                        ? "फ़ील्ड ठीक करके \"ड्राफ्ट सेव करें\" दबाएँ, फिर समीक्षा जाँच दोबारा चलाएँ।"
                        : "Fix the fields, press \"Save Draft\", then run the review again."}
                    </p>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

    </AppShell>
  );
}