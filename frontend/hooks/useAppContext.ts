"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { LANG_COOKIE, normalizeLang, type Lang } from "@/lib/i18n";
import type { ProfileData } from "@/lib/types";
import { createClient } from "@/utils/supabase/client";

function readLangCookie(): Lang {
  if (typeof document === "undefined") return "en";
  const match = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`));
  return normalizeLang(match ? decodeURIComponent(match[1]) : null);
}

export function useAppContext() {
  const [lang, setLangState] = useState<Lang>("en");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    const cookieLang = readLangCookie();
    setLangState(cookieLang);

    try {
      const data = await apiFetch<ProfileData>("/api/profile");
      setProfile(data);
      if (data.preferred_language === "hi" || data.preferred_language === "en") {
        setLangState(data.preferred_language);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.href = "/login";
        return;
      }
      setBackendError(
        err instanceof Error ? err.message : "Could not load profile.",
      );
      // Fallback: read basic row directly from Supabase so user sees their account
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: row } = await supabase
          .from("profiles")
          .select("id, full_name, mobile_number, preferred_language")
          .eq("id", user.id)
          .maybeSingle();
        setProfile({
          id: user.id,
          full_name: row?.full_name ?? null,
          mobile_number: row?.mobile_number ?? user.phone ?? null,
          preferred_language: normalizeLang(row?.preferred_language ?? cookieLang),
          father_name: null,
          mother_name: null,
          dob: null,
          gender: null,
          category: null,
          email: null,
          address: null,
          district: null,
          pincode: null,
          qualification: null,
          board: null,
          passing_year: null,
          percentage: null,
          field_status: {},
          onboarding_completed: false,
          consent_accepted_at: null,
          completion_percent: row?.full_name ? 14 : 7,
          missing_fields: [],
          needs_review_fields: [],
          schema_migration_needed: false,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const setLang = useCallback(
    async (next: Lang) => {
      setLangState(next);
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
      try {
        await apiFetch<ProfileData>("/api/profile", {
          method: "PUT",
          body: JSON.stringify({ preferred_language: next }),
        });
      } catch {
        // Cookie still persists language even if backend is offline
      }
    },
    [],
  );

  return { lang, setLang, profile, loading, backendError, refreshProfile };
}
