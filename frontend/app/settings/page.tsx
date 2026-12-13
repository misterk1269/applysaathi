"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useAppContext } from "@/hooks/useAppContext";
import { formatIndianPhone } from "@/lib/phone";

export default function SettingsPage() {
  const router = useRouter();
  const { lang, setLang, profile } = useAppContext();

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-extrabold text-ink">
          {lang === "hi" ? "सेटिंग्स और गोपनीयता" : "Settings & Privacy"}
        </h1>

        <section className="rounded-2xl border border-line bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <p className="text-sm font-bold text-ink">
                {lang === "hi" ? "पसंदीदा भाषा" : "Preferred Language"}
              </p>
              <p className="text-xs text-muted">
                {lang === "hi"
                  ? "इंटरफ़ेस और AI सहायक दोनों की भाषा बदलें"
                  : "Applies to UI labels, eligibility explanations, and AI chat"}
              </p>
            </div>
            <LanguageToggle lang={lang} onChange={setLang} />
          </div>

          <div className="border-b border-line pb-4">
            <p className="text-sm font-bold text-ink">
              {lang === "hi" ? "खाता जानकारी" : "Account Information"}
            </p>
            <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">
                  {lang === "hi" ? "नाम" : "Name"}
                </dt>
                <dd className="font-semibold text-ink">
                  {profile?.full_name || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {lang === "hi" ? "मोबाइल" : "Mobile"}
                </dt>
                <dd className="font-semibold text-ink">
                  {formatIndianPhone(profile?.mobile_number) || "—"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="border-b border-line pb-4">
            <div className="flex items-center gap-2 text-sm font-bold text-ink">
              <ShieldCheck className="h-4 w-4 text-ok" />
              <span>
                {lang === "hi" ? "गोपनीयता और सहमति" : "Privacy & Consent"}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              {profile?.consent_accepted_at
                ? `${lang === "hi" ? "सहमति दर्ज तिथि:" : "Consent accepted on:"} ${new Date(profile.consent_accepted_at).toLocaleString()}`
                : lang === "hi"
                  ? "ऑनबोर्डिंग सहमति अभी पूरी नहीं हुई।"
                  : "Onboarding consent has not been recorded yet."}
            </p>
            {!profile?.onboarding_completed && (
              <Link
                href="/onboarding"
                className="mt-2 inline-block text-xs font-semibold text-accent hover:underline"
              >
                {lang === "hi" ? "ऑनबोर्डिंग खोलें" : "Complete Onboarding"}
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 px-5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            <span>{lang === "hi" ? "लॉग आउट करें" : "Sign out"}</span>
          </button>
        </section>
      </div>
    </AppShell>
  );
}
