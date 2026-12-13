"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, FileCheck2, FileText, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import type { ApplicationItem } from "@/lib/types";

export default function ApplicationsPage() {
  const { lang, setLang, profile } = useAppContext();
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ applications: ApplicationItem[] }>(
        "/api/applications",
      );
      setApps(res.applications || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load applications.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  async function handleDeleteDraft(id: string) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/applications/${id}`, { method: "DELETE" });
      await loadApps();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed.");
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-ink">
              {lang === "hi" ? "आवेदन केंद्र" : "Application Center"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {lang === "hi"
                ? "अपने ड्राफ्ट, समीक्षा किए गए और डेमो सबमिट आवेदन ट्रैक करें।"
                : "Track your saved drafts, reviewed forms, and demo portal submissions."}
            </p>
          </div>
          <Link
            href="/apply"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ok px-4 text-sm font-semibold text-white hover:bg-[#0a7556]"
          >
            <span>{lang === "hi" ? "नया ड्राफ्ट शुरू करें" : "New Draft"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <SkeletonCard lines={4} />
        ) : apps.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title={
              lang === "hi" ? "कोई आवेदन नहीं मिला" : "No applications yet"
            }
            description={
              lang === "hi"
                ? "अपना पहला आवेदन ड्राफ्ट बनाने के लिए किसी सरकारी नौकरी को चुनें।"
                : "Select a job listing to create a pre-filled application draft and review it safely."
            }
            actionLabel={lang === "hi" ? "नौकरियाँ देखें" : "Browse Jobs"}
            actionHref="/jobs"
          />
        ) : (
          <div className="space-y-3">
            {apps.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5 shadow-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-ink">
                      {app.jobs?.title || app.job_id}
                    </h2>
                    <StatusBadge
                      variant={
                        app.status === "submitted_demo" ||
                        app.status === "reviewed"
                          ? "green"
                          : "yellow"
                      }
                      label={app.status}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {app.jobs?.organization || "—"} ·{" "}
                    {new Date(app.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/applications/${app.id}/view`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink hover:bg-slate-50"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{lang === "hi" ? "फॉर्म देखें / प्रिंट" : "View / Print Form"}</span>
                  </Link>
                  {app.status !== "submitted_demo" && (
                    <Link
                      href={`/apply/${app.job_id}?applicationId=${app.id}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-ink-2"
                    >
                      <span>
                        {lang === "hi" ? "समीक्षा / जारी रखें" : "Review / Continue"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {app.status !== "submitted_demo" && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDraft(app.id)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "हटाएँ" : "Delete"}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
