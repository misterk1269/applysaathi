"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, ShieldCheck, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { EligibilityReport, JobItem } from "@/lib/types";

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { lang, setLang, profile } = useAppContext();
  const [job, setJob] = useState<JobItem | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch<{ job: JobItem; eligibility: EligibilityReport }>(
          `/api/jobs/${params.id}/eligibility?lang=${lang}`,
          { method: "POST" },
        );
        if (!active) return;
        setJob(res.job);
        setEligibility(res.eligibility);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load job details.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (params.id) void load();
    return () => {
      active = false;
    };
  }, [params.id, lang]);

  async function handleStartDraft() {
    if (!job) return;
    setCreatingDraft(true);
    try {
      const res = await apiFetch<{ application: { id: string } }>(
        "/api/applications",
        {
          method: "POST",
          body: JSON.stringify({ job_id: job.id, status: "draft" }),
        },
      );
      router.push(`/apply/${job.id}?applicationId=${res.application.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not start draft application.",
      );
    } finally {
      setCreatingDraft(false);
    }
  }

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      <div className="space-y-6">
        <Link
          href="/jobs"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ok hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{lang === "hi" ? "सभी नौकरियाँ" : "Back to jobs"}</span>
        </Link>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <SkeletonCard lines={5} />
        ) : job ? (
          <>
            <section className="rounded-3xl border border-line bg-white p-6 shadow-xs sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                {job.is_demo && <StatusBadge variant="blue" label="DEMO NOTICE" />}
                {job.source_name && (
                  <StatusBadge variant="neutral" label={job.source_name} />
                )}
              </div>
              <h1 className="mt-3 text-2xl font-extrabold text-ink">
                {job.title}
              </h1>
              <p className="mt-1 text-sm font-medium text-muted">
                {job.organization}
              </p>

              {(lang === "hi" ? job.summary_hi || job.summary_en : job.summary_en) && (
                <p className="mt-4 text-sm leading-relaxed text-ink">
                  {lang === "hi" ? job.summary_hi || job.summary_en : job.summary_en}
                </p>
              )}

              <dl className="mt-5 grid gap-3 rounded-2xl bg-[#f8fafc] p-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted">
                    {lang === "hi" ? "योग्यता" : "Qualification"}
                  </dt>
                  <dd className="font-bold text-ink">{job.qualification || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">
                    {lang === "hi" ? "आयु सीमा" : "Age limit"}
                  </dt>
                  <dd className="font-bold text-ink">{job.age_limit || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">
                    {lang === "hi" ? "अंतिम तिथि" : "Last date"}
                  </dt>
                  <dd className="font-bold text-ink">{job.last_date || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">
                    {lang === "hi" ? "अंतिम सत्यापन" : "Last verified"}
                  </dt>
                  <dd className="font-bold text-ink">
                    {job.last_verified_at || "—"}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={creatingDraft}
                  onClick={handleStartDraft}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ok px-5 text-sm font-semibold text-white hover:bg-[#0a7556] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {creatingDraft
                      ? lang === "hi"
                        ? "तैयार हो रहा है..."
                        : "Creating draft..."
                      : lang === "hi"
                        ? "गाइडेड आवेदन शुरू करें"
                        : "Start Guided Application"}
                  </span>
                </button>

                {job.application_link && (
                  <a
                    href={job.application_link}
                    target={
                      job.application_link.startsWith("/") ? "_self" : "_blank"
                    }
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-ink hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>
                      {lang === "hi" ? "आवेदन पोर्टल खोलें" : "Open Application Link"}
                    </span>
                  </a>
                )}
              </div>
            </section>

            {/* Eligibility Report */}
            {eligibility && (
              <section className="rounded-3xl border border-line bg-white p-6 shadow-xs sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-ink" />
                    <h2 className="text-lg font-extrabold text-ink">
                      {lang === "hi" ? "पात्रता जाँच रिपोर्ट" : "Eligibility Evaluation"}
                    </h2>
                  </div>
                  <StatusBadge
                    variant={
                      eligibility.overall_status === "eligible"
                        ? "green"
                        : eligibility.overall_status === "not_eligible"
                          ? "red"
                          : "yellow"
                    }
                    label={
                      eligibility.overall_status === "eligible"
                        ? lang === "hi"
                          ? "पात्र"
                          : "Eligible"
                        : eligibility.overall_status === "not_eligible"
                          ? lang === "hi"
                            ? "पात्र नहीं"
                            : "Not Eligible"
                          : lang === "hi"
                            ? "सत्यापन आवश्यक"
                            : "Needs Verification"
                    }
                  />
                </div>

                <div className="mt-4 space-y-2.5">
                  {eligibility.checks.map((c) => (
                    <div
                      key={c.criterion}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3.5"
                    >
                      <span className="text-sm font-bold capitalize text-ink">
                        {c.criterion}
                      </span>
                      <span className="text-sm text-muted">{c.detail}</span>
                      <StatusBadge
                        variant={
                          c.status === "pass"
                            ? "green"
                            : c.status === "fail"
                              ? "red"
                              : "yellow"
                        }
                        label={c.status}
                      />
                    </div>
                  ))}
                </div>

                {eligibility.missing_fields.length > 0 && (
                  <p className="mt-4 text-xs text-rose-700">
                    {lang === "hi" ? "प्रोफ़ाइल में अधूरे फ़ील्ड:" : "Missing profile fields:"}{" "}
                    <b>{eligibility.missing_fields.join(", ")}</b> —{" "}
                    <Link href="/profile" className="underline">
                      {lang === "hi" ? "प्रोफ़ाइल भरें" : "Complete Profile"}
                    </Link>
                  </p>
                )}

                {eligibility.uncertain_items.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-800">
                    {eligibility.uncertain_items.map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                )}

                <p className="mt-4 text-xs text-muted">{eligibility.disclaimer}</p>
              </section>
            )}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
