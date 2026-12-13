"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  FileCheck2,
  FolderOpen,
  MessageSquare,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { ApplicationItem, DocumentItem, JobItem } from "@/lib/types";

export default function DashboardPage() {
  const { lang, setLang, profile, loading, backendError } = useAppContext();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDashboardData() {
      setDataLoading(true);
      try {
        const [jobsRes, docsRes, appsRes] = await Promise.all([
          apiFetch<{ jobs: JobItem[] }>("/api/jobs"),
          apiFetch<{ documents: DocumentItem[] }>("/api/documents"),
          apiFetch<{ applications: ApplicationItem[] }>("/api/applications"),
        ]);
        if (!active) return;
        setJobs(jobsRes.jobs || []);
        setDocs(docsRes.documents || []);
        setApps(appsRes.applications || []);
      } catch {
        // Error banner already handled if backend is offline
      } finally {
        if (active) setDataLoading(false);
      }
    }
    void loadDashboardData();
    return () => {
      active = false;
    };
  }, []);

  const docTypes = new Set(docs.map((d) => d.document_type));
  const coreDocCount = ["marksheet", "photo", "signature"].filter((t) =>
    docTypes.has(t),
  ).length;

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <div className="space-y-6">
          {backendError && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">
                  {lang === "hi"
                    ? "FastAPI बैकएंड अभी कनेक्ट नहीं है"
                    : "FastAPI backend is not running"}
                </p>
                <p className="mt-1">{backendError}</p>
              </div>
            </div>
          )}

          {profile?.schema_migration_needed && (
            <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">
                  {lang === "hi"
                    ? "प्रोफ़ाइल कॉलम माइग्रेशन बाकी है"
                    : "Optional database column migration pending"}
                </p>
                <p className="mt-1">
                  Run{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">
                    supabase/migrations/001_extend_profiles_and_jobs.sql
                  </code>{" "}
                  in your Supabase SQL Editor to store extended candidate fields
                  (father name, DOB, address, qualification) in{" "}
                  <code>profiles</code>.
                </p>
              </div>
            </div>
          )}

          {/* Welcome Banner */}
          <section className="rounded-3xl bg-[linear-gradient(120deg,#0f2547,#1c3a6b)] p-6 text-white shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-2xl font-extrabold sm:text-3xl">
                  {lang === "hi" ? "नमस्ते" : "Welcome"}
                  {profile?.full_name ? `, ${profile.full_name}` : ""}
                </h1>
                <p className="mt-1.5 text-sm text-slate-200">
                  {lang === "hi"
                    ? "अपनी प्रोफ़ाइल पूरी करें, दस्तावेज़ जाँचें और सही सरकारी नौकरी के लिए आवेदन तैयार करें।"
                    : "Complete your verified profile, check eligibility, and prepare your applications with guided review."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {!profile?.onboarding_completed && (
                  <Link
                    href="/onboarding"
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25"
                  >
                    <span>
                      {lang === "hi" ? "ऑनबोर्डिंग पूरी करें" : "Finish Onboarding"}
                    </span>
                  </Link>
                )}
                <Link
                  href="/apply"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ok px-5 text-sm font-semibold text-white hover:bg-[#0a7556]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden />
                  <span>
                    {lang === "hi" ? "फॉर्म शुरू करें" : "Start Guided Application"}
                  </span>
                </Link>
              </div>
            </div>
          </section>

          {/* Key Metrics */}
          <section className="grid gap-4 sm:grid-cols-3">
            <Link
              href="/profile"
              className="rounded-2xl border border-line bg-white p-5 shadow-xs transition hover:border-ok/50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {lang === "hi" ? "प्रोफ़ाइल पूर्णता" : "Profile Completion"}
                </span>
                <UserCheck className="h-4 w-4 text-ok" aria-hidden />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-ink">
                {profile?.completion_percent ?? 0}%
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-ok transition-all"
                  style={{ width: `${profile?.completion_percent ?? 0}%` }}
                />
              </div>
            </Link>

            <Link
              href="/documents"
              className="rounded-2xl border border-line bg-white p-5 shadow-xs transition hover:border-ok/50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {lang === "hi" ? "मुख्य दस्तावेज़" : "Core Documents"}
                </span>
                <FolderOpen className="h-4 w-4 text-accent" aria-hidden />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-ink">
                {coreDocCount}/3
              </p>
              <p className="mt-2 text-xs text-muted">
                {lang === "hi"
                  ? "मार्कशीट, पासपोर्ट फोटो और हस्ताक्षर"
                  : "Marksheet, passport photo & signature"}
              </p>
            </Link>

            <Link
              href="/applications"
              className="rounded-2xl border border-line bg-white p-5 shadow-xs transition hover:border-ok/50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {lang === "hi" ? "मेरे आवेदन" : "Applications"}
                </span>
                <FileCheck2 className="h-4 w-4 text-saffron" aria-hidden />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-ink">
                {apps.length}
              </p>
              <p className="mt-2 text-xs text-muted">
                {lang === "hi"
                  ? "ड्राफ्ट और समीक्षा किए गए फॉर्म"
                  : "Saved drafts & reviewed forms"}
              </p>
            </Link>
          </section>

          {/* Quick Actions */}
          <section className="grid gap-3 sm:grid-cols-4">
            {[
              {
                href: "/documents",
                icon: FolderOpen,
                title: lang === "hi" ? "मार्कशीट अपलोड" : "Upload Marksheet",
                sub: lang === "hi" ? "OCR से ऑटो-भरें" : "Extract via OCR",
              },
              {
                href: "/chat",
                icon: MessageSquare,
                title: lang === "hi" ? "AI से पूछें" : "Ask AI Assistant",
                sub: lang === "hi" ? "हिन्दी व English में" : "Hindi & English help",
              },
              {
                href: "/jobs",
                icon: Briefcase,
                title: lang === "hi" ? "नौकरियाँ देखें" : "Browse Jobs",
                sub: lang === "hi" ? "पात्रता के अनुसार" : "Check notices",
              },
              {
                href: "/mock-portal",
                icon: Sparkles,
                title: lang === "hi" ? "मॉक पोर्टल टेस्ट" : "Test Mock Portal",
                sub: lang === "hi" ? "लाइव ऑटोफिल डेमो" : "Safe autofill demo",
              },
            ].map(({ href, icon: Icon, title, sub }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-xs transition hover:border-ink/25"
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-ink">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{title}</p>
                  <p className="truncate text-xs text-muted">{sub}</p>
                </div>
              </Link>
            ))}
          </section>

          {/* Recommended Jobs & Recent Applications */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-ink">
                  {lang === "hi" ? "उपलब्ध सरकारी नौकरियाँ" : "Job Notices"}
                </h2>
                <Link
                  href="/jobs"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  <span>{lang === "hi" ? "सभी देखें" : "View all"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {dataLoading ? (
                  <SkeletonCard lines={2} />
                ) : jobs.length === 0 ? (
                  <EmptyState
                    icon={Briefcase}
                    title={
                      lang === "hi"
                        ? "कोई नौकरी सूची नहीं मिली"
                        : "No job listings yet"
                    }
                    description={
                      lang === "hi"
                        ? "डेटाबेस में अभी कोई नौकरी नहीं है। स्थानीय टेस्टिंग के लिए backend/scripts/seed_demo_jobs.py चलाएँ।"
                        : "Your Supabase jobs table is currently empty. Run backend/scripts/seed_demo_jobs.py to load clearly labelled demo notices."
                    }
                    actionLabel={lang === "hi" ? "नौकरी पेज खोलें" : "Open Jobs"}
                    actionHref="/jobs"
                  />
                ) : (
                  jobs.slice(0, 3).map((job) => (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      className="block rounded-xl border border-line p-4 transition hover:border-ok/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-ink">{job.title}</p>
                        {job.is_demo && <StatusBadge variant="blue" label="DEMO" />}
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {job.organization || "—"} ·{" "}
                        {job.qualification || "Any"} ·{" "}
                        {job.last_date || "Check notice"}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-ink">
                  {lang === "hi" ? "हालिया गतिविधि" : "Recent Applications"}
                </h2>
                <Link
                  href="/applications"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  <span>{lang === "hi" ? "सभी देखें" : "View all"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {dataLoading ? (
                  <SkeletonCard lines={2} />
                ) : apps.length === 0 ? (
                  <EmptyState
                    icon={FileCheck2}
                    title={
                      lang === "hi"
                        ? "अभी कोई आवेदन नहीं"
                        : "No applications started yet"
                    }
                    description={
                      lang === "hi"
                        ? "किसी परीक्षा का चयन करके अपना पहला सुरक्षित ड्राफ्ट बनाएँ।"
                        : "Pick a job listing and run eligibility + review to save your first application draft."
                    }
                    actionLabel={
                      lang === "hi" ? "आवेदन शुरू करें" : "Start Application"
                    }
                    actionHref="/apply"
                  />
                ) : (
                  apps.slice(0, 3).map((app) => (
                    <Link
                      key={app.id}
                      href={`/apply/${app.job_id}?applicationId=${app.id}`}
                      className="flex items-center justify-between rounded-xl border border-line p-4 transition hover:border-ok/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {app.jobs?.title || app.job_id}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {new Date(app.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <StatusBadge
                        variant={
                          app.status === "submitted_demo" ||
                          app.status === "reviewed"
                            ? "green"
                            : "yellow"
                        }
                        label={app.status}
                      />
                    </Link>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
