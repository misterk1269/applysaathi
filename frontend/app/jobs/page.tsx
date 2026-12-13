"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark, Briefcase, ExternalLink, Search, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { JobItem } from "@/lib/types";

export default function JobsPage() {
  const { lang, setLang, profile } = useAppContext();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [qualFilter, setQualFilter] = useState("");
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("as_bookmarked_jobs") || "[]");
      if (Array.isArray(saved)) setBookmarks(saved);
    } catch {
      setBookmarks([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (qualFilter) params.set("qualification", qualFilter);
        const query = params.toString() ? `?${params.toString()}` : "";
        const res = await apiFetch<{ jobs: JobItem[] }>(`/api/jobs${query}`);
        if (active) setJobs(res.jobs || []);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to load jobs.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [search, qualFilter]);

  function toggleBookmark(id: string) {
    const next = bookmarks.includes(id)
      ? bookmarks.filter((item) => item !== id)
      : [...bookmarks, id];
    setBookmarks(next);
    localStorage.setItem("as_bookmarked_jobs", JSON.stringify(next));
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
            {lang === "hi" ? "सरकारी नौकरी अवसर" : "Government Job Listings"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lang === "hi"
              ? "पात्रता जाँचें, आवश्यक दस्तावेज़ देखें और गाइडेड आवेदन शुरू करें।"
              : "Check qualification and age criteria from stored notices before drafting an application."}
          </p>
        </div>

        {/* Search & Filter */}
        <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 shadow-xs sm:grid-cols-[1fr_220px]">
          <div className="flex h-11 items-center gap-2 rounded-xl border border-line px-3.5">
            <Search className="h-4 w-4 text-muted" aria-hidden />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "पद या विभाग खोजें..."
                  : "Search by title or organization..."
              }
              className="w-full text-sm text-ink focus:outline-none"
            />
          </div>

          <select
            value={qualFilter}
            onChange={(e) => setQualFilter(e.target.value)}
            className="h-11 rounded-xl border border-line bg-white px-3.5 text-sm text-ink focus:outline-none"
          >
            <option value="">
              {lang === "hi" ? "सभी योग्यताएँ" : "All qualifications"}
            </option>
            <option value="Class 10">Class 10</option>
            <option value="Class 12">Class 12</option>
            <option value="Graduate">Graduate</option>
          </select>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={
              lang === "hi" ? "कोई नौकरी नहीं मिली" : "No job listings found"
            }
            description={
              lang === "hi"
                ? "फ़िल्टर बदलें या backend/scripts/seed_demo_jobs.py से डेमो नौकरियाँ जोड़ें।"
                : "Adjust your filters or run backend/scripts/seed_demo_jobs.py to add clearly labelled demo jobs for local testing."
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => {
              const saved = bookmarks.includes(job.id);
              return (
                <article
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-xs transition hover:border-ink/25"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {job.is_demo && <StatusBadge variant="blue" label="DEMO" />}
                        <StatusBadge
                          variant="neutral"
                          label={job.qualification || "See notice"}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(job.id)}
                        aria-label="Bookmark job"
                        className={`grid h-9 w-9 place-items-center rounded-lg border ${
                          saved
                            ? "border-ok bg-emerald-50 text-ok"
                            : "border-line text-muted hover:text-ink"
                        }`}
                      >
                        <Bookmark className="h-4 w-4" />
                      </button>
                    </div>

                    <h2 className="mt-3 text-base font-extrabold text-ink">
                      {job.title}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-muted">
                      {job.organization || "Government Authority"}
                    </p>

                    <dl className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#f8fafc] p-3 text-xs">
                      <div>
                        <dt className="text-muted">
                          {lang === "hi" ? "आयु सीमा" : "Age limit"}
                        </dt>
                        <dd className="font-bold text-ink">
                          {job.age_limit || "Check notice"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">
                          {lang === "hi" ? "अंतिम तिथि" : "Last date"}
                        </dt>
                        <dd className="font-bold text-ink">
                          {job.last_date || "Check notice"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-ink-2"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>
                        {lang === "hi"
                          ? "विवरण और पात्रता"
                          : "Details & Eligibility"}
                      </span>
                    </Link>
                    {job.application_link && (
                      <a
                        href={job.application_link}
                        target={
                          job.application_link.startsWith("/") ? "_self" : "_blank"
                        }
                        rel="noreferrer"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3.5 text-xs font-semibold text-ink hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>
                          {lang === "hi" ? "पोर्टल लिंक" : "Portal Link"}
                        </span>
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
