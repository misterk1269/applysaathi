"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch, ApiError } from "@/lib/api";
import { FIELD_LABELS } from "@/lib/i18n";
import type { ProfileData } from "@/lib/types";

type EditableField =
  | "full_name"
  | "father_name"
  | "mother_name"
  | "dob"
  | "gender"
  | "category"
  | "mobile_number"
  | "email"
  | "address"
  | "district"
  | "pincode"
  | "qualification"
  | "board"
  | "passing_year"
  | "percentage";

const SECTIONS: Array<{
  titleEn: string;
  titleHi: string;
  fields: Array<{
    key: EditableField;
    type?: "text" | "date" | "email" | "select";
    options?: string[];
    placeholder?: string;
  }>;
}> = [
  {
    titleEn: "Personal Details",
    titleHi: "व्यक्तिगत जानकारी",
    fields: [
      { key: "full_name", placeholder: "RIMA DAS" },
      { key: "father_name", placeholder: "SUBIR DAS" },
      { key: "mother_name", placeholder: "MITA DAS" },
      { key: "dob", type: "date" },
      { key: "gender", type: "select", options: ["Male", "Female", "Other"] },
      { key: "mobile_number", placeholder: "10-digit mobile" },
      { key: "email", type: "email", placeholder: "name@example.com" },
    ],
  },
  {
    titleEn: "Category & Eligibility",
    titleHi: "श्रेणी और पात्रता",
    fields: [
      {
        key: "category",
        type: "select",
        options: ["General", "OBC", "OBC-NCL", "OBC-A", "OBC-B", "SC", "ST", "EWS"],
      },
    ],
  },
  {
    titleEn: "Address Details",
    titleHi: "पता विवरण",
    fields: [
      { key: "address", placeholder: "Village / Town, Post Office" },
      { key: "district", placeholder: "District" },
      { key: "pincode", placeholder: "6-digit PIN" },
    ],
  },
  {
    titleEn: "Educational Qualification",
    titleHi: "शैक्षणिक योग्यता",
    fields: [
      {
        key: "qualification",
        type: "select",
        options: ["Class 10", "Class 12", "Graduate"],
      },
      { key: "board", placeholder: "e.g. CBSE, WBBSE, UPMSP" },
      { key: "passing_year", placeholder: "e.g. 2022" },
      { key: "percentage", placeholder: "e.g. 78.5" },
    ],
  },
];

export default function ProfilePage() {
  const { lang, setLang, profile, loading, backendError, refreshProfile } =
    useAppContext();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!profile) return;
    const next: Record<string, string> = {};
    for (const sec of SECTIONS) {
      for (const f of sec.fields) {
        next[f.key] = String(profile[f.key] ?? "");
      }
    }
    setForm(next);
  }, [profile]);

  function getFieldBadge(key: string) {
    const val = form[key];
    const st = profile?.field_status?.[key];
    if (!val) {
      return (
        <StatusBadge
          variant="red"
          label={lang === "hi" ? "अपूर्ण" : "Missing"}
        />
      );
    }
    if (st === "needs_review") {
      return (
        <StatusBadge
          variant="yellow"
          label={lang === "hi" ? "पुष्टि बाकी" : "Needs confirmation"}
        />
      );
    }
    return (
      <StatusBadge
        variant="green"
        label={
          st === "verified"
            ? lang === "hi"
              ? "सत्यापित"
              : "Verified"
            : lang === "hi"
              ? "सेव"
              : "Saved"
        }
      />
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setErrorMsg(null);
    setFieldErrors({});
    try {
      const updated = await apiFetch<ProfileData>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...form,
          preferred_language: lang,
        }),
      });
      if (updated.schema_migration_needed) {
        setErrorMsg(
          lang === "hi"
            ? "बेस प्रोफ़ाइल सेव हुई। सभी कॉलम सेव करने के लिए कृपया Supabase में 001_extend_profiles_and_jobs.sql चलाएँ।"
            : "Base fields saved. Run supabase/migrations/001_extend_profiles_and_jobs.sql in Supabase SQL Editor to persist extended columns.",
        );
      } else {
        setSaveMsg(
          lang === "hi"
            ? "आपकी प्रोफ़ाइल सुरक्षित रूप से सेव हो गई।"
            : "Profile saved securely.",
        );
      }
      await refreshProfile();
    } catch (err) {
      if (
        err instanceof ApiError &&
        typeof err.detail === "object" &&
        err.detail &&
        "errors" in err.detail
      ) {
        setFieldErrors(
          (err.detail as { errors: Record<string, string> }).errors || {},
        );
      }
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  const labels = FIELD_LABELS[lang];

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              {lang === "hi" ? "मेरी प्रोफ़ाइल" : "My Candidate Profile"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {lang === "hi"
                ? "यहाँ भरी गई जानकारी पात्रता जाँच और सभी फॉर्म ड्राफ्ट में उपयोग होती है।"
                : "Details saved here power eligibility checks and pre-fill your application drafts."}
            </p>
          </div>
          {profile && (
            <div className="rounded-2xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-ink">
              {lang === "hi" ? "पूर्णता:" : "Completion:"}{" "}
              <span className="text-ok">{profile.completion_percent}%</span>
            </div>
          )}
        </div>

        {backendError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {backendError}
          </div>
        )}

        {saveMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={3} />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            {SECTIONS.map((section) => (
              <section
                key={section.titleEn}
                className="rounded-2xl border border-line bg-white p-5 shadow-xs sm:p-6"
              >
                <h2 className="border-b border-line pb-3 text-base font-bold text-ink">
                  {lang === "hi" ? section.titleHi : section.titleEn}
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {section.fields.map((field) => (
                    <div key={field.key} className="grid gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={field.key}
                          className="text-xs font-bold text-ink"
                        >
                          {labels[field.key]}
                        </label>
                        {getFieldBadge(field.key)}
                      </div>

                      {field.type === "select" ? (
                        <select
                          id={field.key}
                          value={form[field.key] ?? ""}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          className="h-11 rounded-xl border border-line bg-white px-3.5 text-sm text-ink focus:border-accent focus:outline-none"
                        >
                          <option value="">
                            {lang === "hi" ? "-- चुनें --" : "-- Select --"}
                          </option>
                          {field.options?.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={field.key}
                          type={field.type || "text"}
                          value={form[field.key] ?? ""}
                          placeholder={field.placeholder}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          className="h-11 rounded-xl border border-line bg-white px-3.5 text-sm text-ink focus:border-accent focus:outline-none"
                        />
                      )}

                      {fieldErrors[field.key] && (
                        <span className="text-xs font-medium text-rose-700">
                          {fieldErrors[field.key]}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-ok px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a7556] disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden />
                <span>
                  {saving
                    ? lang === "hi"
                      ? "सेव हो रहा है..."
                      : "Saving..."
                    : lang === "hi"
                      ? "प्रोफ़ाइल सेव करें"
                      : "Save Profile"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
