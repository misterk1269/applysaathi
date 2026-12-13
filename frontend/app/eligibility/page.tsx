"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { EligibilityReport, JobItem } from "@/lib/types";

export default function EligibilityPage() {
  const { lang, setLang, profile } = useAppContext();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [report, setReport] = useState<EligibilityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    async function loadJobs() {
      setLoading(true);
      try {
        const res = await apiFetch<{ jobs: JobItem[] }>("/api/jobs");
        const list = res.jobs || [];
        setJobs(list);
        if (list[0]) setSelectedJobId(list[0].id);
      } finally {
        setLoading(false);
      }
    }
    void loadJobs();
  }, []);

  async function runCheck() {
    if (!selectedJobId) return;
    setChecking(true);
    try {
      const res = await apiFetch<{ eligibility: EligibilityReport }>(
        `/api/jobs/${selectedJobId}/eligibility?lang=${lang}`,
        { method: "POST" },
      );
      setReport(res.eligibility);
    } finally {
      setChecking(false);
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
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            {lang === "hi" ? "पात्रता जाँचक" : "Eligibility Checker"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lang === "hi"
              ? "अपनी सेव की गई प्रोफ़ाइल के आधार पर किसी भी नौकरी की पात्रता जाँचें।"
              : "Evaluate your saved qualification, age, and category against stored job criteria."}
          </p>
        </div>

        {loading ? (
          <SkeletonCard lines={3} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={lang === "hi" ? "कोई नौकरी उपलब्ध नहीं" : "No jobs available"}
            description={
              lang === "hi"
                ? "पात्रता जाँचने के लिए पहले डेमो नौकरियाँ सीड करें।"
                : "Seed demo jobs using backend/scripts/seed_demo_jobs.py to test eligibility checks."
            }
            actionLabel={lang === "hi" ? "नौकरी पेज" : "View Jobs"}
            actionHref="/jobs"
          />
        ) : (
          <div className="rounded-2xl border border-line bg-white p-5 shadow-xs sm:p-6">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="h-11 rounded-xl border border-line bg-white px-3.5 text-sm text-ink"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={checking || !selectedJobId}
                onClick={runCheck}
                className="h-11 rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50"
              >
                {checking
                  ? lang === "hi"
                    ? "जाँच हो रही है..."
                    : "Checking..."
                  : lang === "hi"
                    ? "पात्रता जाँचें"
                    : "Check Eligibility"}
              </button>
            </div>

            {report && (
              <div className="mt-6 space-y-4 border-t border-line pt-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-ink">
                    {lang === "hi" ? "परिणाम:" : "Overall Result:"}
                  </span>
                  <StatusBadge
                    variant={
                      report.overall_status === "eligible"
                        ? "green"
                        : report.overall_status === "not_eligible"
                          ? "red"
                          : "yellow"
                    }
                    label={report.overall_status}
                  />
                </div>

                {report.checks.map((c) => (
                  <div
                    key={c.criterion}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3.5 text-sm"
                  >
                    <strong className="capitalize text-ink">{c.criterion}</strong>
                    <span className="text-muted">{c.detail}</span>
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

                {report.missing_fields.length > 0 && (
                  <p className="text-xs text-rose-700">
                    Missing: {report.missing_fields.join(", ")} —{" "}
                    <Link href="/profile" className="underline">
                      Update Profile
                    </Link>
                  </p>
                )}

                <p className="text-xs text-muted">{report.disclaimer}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
