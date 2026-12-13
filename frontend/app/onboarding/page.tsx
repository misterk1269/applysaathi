"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/SkeletonCard";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";

export default function OnboardingPage() {
  const router = useRouter();
  const { lang, setLang, profile, loading, backendError, refreshProfile } =
    useAppContext();
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleFinishOnboarding() {
    if (!consent) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          preferred_language: lang,
          onboarding_completed: true,
          consent_accepted: true,
        }),
      });
      await refreshProfile();
      router.push("/profile");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save onboarding state.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      {loading ? (
        <SkeletonCard lines={4} />
      ) : (
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              <span>
                {lang === "hi" ? "स्वागत है — आसान शुरुआत" : "Welcome Setup"}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-extrabold text-ink sm:text-3xl">
              {lang === "hi"
                ? "ApplySaathi में आपका स्वागत है"
                : "Set up your ApplySaathi profile"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {lang === "hi"
                ? "आगे बढ़ने से पहले अपनी पसंदीदा भाषा चुनें और समझें कि आपका डेटा कैसे सुरक्षित रहता है।"
                : "Choose your preferred language and review how ApplySaathi protects your personal documents."}
            </p>

            {backendError && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                {backendError}
              </div>
            )}

            {/* Step 1: Language */}
            <div className="mt-6">
              <p className="text-sm font-bold text-ink">
                {lang === "hi"
                  ? "1. पसंदीदा भाषा चुनें"
                  : "1. Choose your preferred language"}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`min-h-12 rounded-xl border px-4 text-sm font-semibold transition ${
                    lang === "en"
                      ? "border-ok bg-emerald-50 text-ok"
                      : "border-line bg-white text-ink"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang("hi")}
                  className={`min-h-12 rounded-xl border px-4 text-sm font-semibold transition ${
                    lang === "hi"
                      ? "border-ok bg-emerald-50 text-ok"
                      : "border-line bg-white text-ink"
                  }`}
                >
                  हिन्दी (Hindi)
                </button>
              </div>
            </div>

            {/* Step 2: How profile works */}
            <div className="mt-6 space-y-3 rounded-2xl border border-line bg-[#f8fafc] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok" />
                <div>
                  <p className="text-sm font-bold text-ink">
                    {lang === "hi"
                      ? "एक प्रोफ़ाइल, कई आवेदन"
                      : "Fill your details once, reuse everywhere"}
                  </p>
                  <p className="text-xs leading-relaxed text-muted">
                    {lang === "hi"
                      ? "आपका नाम, जन्म तिथि, पता और शिक्षा विवरण हर नई परीक्षा के फॉर्म में काम आएँगे।"
                      : "Your personal, address, and marksheet details populate eligibility checks and drafts automatically."}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
                <div>
                  <p className="text-sm font-bold text-ink">
                    {lang === "hi"
                      ? "संवेदनशील दस्तावेज़ केवल आपकी सहमति से"
                      : "Private document storage & strict consent"}
                  </p>
                  <p className="text-xs leading-relaxed text-muted">
                    {lang === "hi"
                      ? "आधार या श्रेणी प्रमाणपत्र तभी अपलोड करें जब चुनी हुई परीक्षा में ज़रूरी हो और आप सहमति दें। हम कभी भी अपने आप फॉर्म सबमिट नहीं करते।"
                      : "Upload supporting certificates only when required for a chosen exam. ApplySaathi never auto-submits real government applications."}
                  </p>
                </div>
              </div>
            </div>

            {/* Step 3: Consent */}
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 h-4 w-4 accent-ok"
              />
              <span className="text-sm leading-relaxed text-ink">
                {lang === "hi"
                  ? "मैं अपनी जानकारी और दस्तावेज़ ApplySaathi में सुरक्षित रखने की सहमति देता/देती हूँ और समझता/समझती हूँ कि फाइनल सबमिट हमेशा मुझे स्वयं करना होगा।"
                  : "I consent to storing my profile and uploaded documents privately in ApplySaathi, and I understand I must review and manually submit every final application myself."}
              </span>
            </label>

            {errorMsg && (
              <p className="mt-3 text-sm font-medium text-rose-700">
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              disabled={!consent || saving}
              onClick={handleFinishOnboarding}
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ok text-base font-semibold text-white transition hover:bg-[#0a7556] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-5 w-5" aria-hidden />
              <span>
                {saving
                  ? lang === "hi"
                    ? "सेव हो रहा है..."
                    : "Saving..."
                  : lang === "hi"
                    ? "सहमति दें और प्रोफ़ाइल भरें"
                    : "Accept & Continue to My Profile"}
              </span>
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
