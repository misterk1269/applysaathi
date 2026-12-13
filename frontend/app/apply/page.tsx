"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { JobItem } from "@/lib/types";

export default function ApplyIndexPage() {
  const router = useRouter();
  const { lang, setLang, profile } = useAppContext();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch<{ jobs: JobItem[] }>("/api/jobs");
        setJobs(res.jobs || []);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function startForJob(jobId: string) {
    const res = await apiFetch<{ application: { id: string } }>(
      "/api/applications",
      {
        method: "POST",
        body: JSON.stringify({ job_id: jobId, status: "draft" }),
      },
    );
    router.push(`/apply/${jobId}?applicationId=${res.application.id}`);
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
            {lang === "hi" ? "गाइडेड फॉर्म सहायक" : "Guided Application Assistant"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lang === "hi"
              ? "पात्रता जाँचने, ड्राफ्ट की समीक्षा करने और मॉक पोर्टल पर लाइव भरने के लिए नौकरी चुनें।"
              : "Choose a job to check eligibility, review saved fields, and test mock portal autofill."}
          </p>
        </div>

        {loading ? (
          <SkeletonCard lines={3} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title={lang === "hi" ? "कोई नौकरी सूची नहीं" : "No job listings yet"}
            description={
              lang === "hi"
                ? "पहले backend/scripts/seed_demo_jobs.py चलाकर डेमो नौकरियाँ जोड़ें या सीधे मॉक पोर्टल देखें।"
                : "Seed demo jobs with backend/scripts/seed_demo_jobs.py, or preview the mock portal directly."
            }
            actionLabel={lang === "hi" ? "मॉक पोर्टल खोलें" : "Open Mock Portal"}
            actionHref="/mock-portal"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-xs"
              >
                <div>
                  <h2 className="text-base font-bold text-ink">{job.title}</h2>
                  <p className="mt-1 text-xs text-muted">
                    {job.organization} · {job.qualification} · {job.age_limit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void startForJob(job.id)}
                  className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ok px-4 text-sm font-semibold text-white hover:bg-[#0a7556]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {lang === "hi" ? "ड्राफ्ट तैयार करें" : "Start Guided Draft"}
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
