
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LANG_COOKIE, MESSAGES, type Lang } from "@/lib/i18n";
import {
  formatIndianPhone,
  isValidIndianMobile,
  sanitizeMobileInput,
  toE164India,
} from "@/lib/phone";
import { createClient } from "@/utils/supabase/client";

type OtpAuthFormProps = {
  mode: "login" | "register";
  initialLang: Lang;
};

function isSmsProviderConfigError(message: string): boolean {
  return /twilio|messaging service|sms provider|phone provider|unsupported phone|provider.*disabled|error sending confirmation/i.test(
    message,
  );
}

export function OtpAuthForm({ mode, initialLang }: OtpAuthFormProps) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [smsConfigError, setSmsConfigError] = useState<string | null>(null);

  const t = MESSAGES[lang];

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(
      () => setCooldown((c) => Math.max(0, c - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [cooldown]);

  function handleLangChange(nextLang: Lang) {
    setLang(nextLang);
    document.cookie = `${LANG_COOKIE}=${nextLang}; path=/; max-age=31536000; SameSite=Lax`;
  }

  async function requestOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSmsConfigError(null);

    const trimmedName = fullName.trim().replace(/\s+/g, " ");
    if (mode === "register" && trimmedName.length < 2) {
      setErrorMsg(t.nameRequired);
      return;
    }

    const e164 = toE164India(mobile);
    if (!e164) {
      setErrorMsg(t.mobileInvalid);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        phone: e164,
        options:
          mode === "register"
            ? {
                data: {
                  full_name: trimmedName,
                  preferred_language: lang,
                },
              }
            : undefined,
      });

      if (error) {
        if (isSmsProviderConfigError(error.message)) {
          setSmsConfigError(error.message);
        } else {
          setErrorMsg(error.message || t.genericAuthError);
        }
        return;
      }

      setStep("otp");
      setCooldown(30);
    } catch {
      setErrorMsg(t.genericAuthError);
    } finally {
      setLoading(false);
    }
  }

  // Development-only Demo Login using real Supabase authentication.
  async function handleDemoLogin() {
    setErrorMsg(null);
    setSmsConfigError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/dev-demo-login", {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok) {
        setErrorMsg(result.error || "Demo login failed.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSmsConfigError(null);

    const e164 = toE164India(mobile);
    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
    if (!e164 || cleanOtp.length !== 6) {
      setErrorMsg(t.otpInvalidOrExpired);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.verifyOtp({
        phone: e164,
        token: cleanOtp,
        type: "sms",
      });

      if (error || !data.user) {
        setErrorMsg(t.otpInvalidOrExpired);
        return;
      }

      const trimmedName = fullName.trim().replace(/\s+/g, " ");
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", data.user.id)
        .maybeSingle();

      if (!existingProfile) {
        const { error: insertError } = await supabase.from("profiles").insert({
          id: data.user.id,
          full_name:
            mode === "register"
              ? trimmedName
              : (data.user.user_metadata?.full_name as string | undefined) ??
                null,
          mobile_number: e164,
          preferred_language: lang,
        });

        if (insertError) {
          setErrorMsg(insertError.message);
          return;
        }
      } else if (mode === "register") {
        const { error: updateError } = await supabase
          .from("profiles")
          .update({
            full_name: trimmedName,
            mobile_number: e164,
            preferred_language: lang,
          })
          .eq("id", data.user.id);

        if (updateError) {
          setErrorMsg(updateError.message);
          return;
        }
      }

      document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
      router.push("/dashboard");
      router.refresh();
    } catch {
      setErrorMsg(t.genericAuthError);
    } finally {
      setLoading(false);
    }
  }

  const mobileValid = isValidIndianMobile(mobile);

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3px)] w-full max-w-md flex-col px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-ok hover:underline"
        >
          {t.backHome}
        </Link>

        <div
          className="inline-flex rounded-full border border-line bg-white p-1"
          role="group"
          aria-label={t.preferredLangLabel}
        >
          {(["en", "hi"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => handleLangChange(code)}
              className={`min-h-9 rounded-full px-3 text-xs font-semibold transition ${
                lang === code
                  ? "bg-ink text-white"
                  : "text-muted hover:text-ink"
              }`}
            >
              {code === "en" ? t.langEnglish : t.langHindi}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-[22px] border border-line bg-white p-6 shadow-[0_16px_40px_#0f254714] sm:p-8">
        <h1 className="text-2xl font-extrabold text-ink">
          {step === "otp"
            ? t.otpTitle
            : mode === "login"
              ? t.loginTitle
              : t.registerTitle}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-muted">
          {step === "otp"
            ? `${t.otpSentTo} ${formatIndianPhone(mobile)}`
            : mode === "login"
              ? t.loginSub
              : t.registerSub}
        </p>

        {smsConfigError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-saffron/50 bg-[#fff8eb] p-3.5 text-sm text-[#7a4b00]"
          >
            <p className="font-bold">{t.smsNotConfiguredTitle}</p>
            <p className="mt-1 leading-relaxed">{t.smsNotConfiguredBody}</p>
            <p className="mt-2 text-xs text-[#8f6012]">
              Supabase: {smsConfigError}
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#f1b5b0] bg-[#fdecea] p-3.5 text-sm font-medium text-[#8a1c14]"
          >
            {errorMsg}
          </div>
        )}

        {step === "phone" ? (
          <form className="mt-6 grid gap-4" onSubmit={requestOtp}>
            {mode === "register" && (
              <>
                <label className="grid gap-1.5 text-sm font-semibold text-ink">
                  {t.fullNameLabel}
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.fullNamePlaceholder}
                    autoComplete="name"
                    className="h-12 rounded-xl border border-line px-4 text-base font-normal focus:border-accent focus:outline-none"
                  />
                </label>

                <div className="grid gap-1.5">
                  <span className="text-sm font-semibold text-ink">
                    {t.preferredLangLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(["en", "hi"] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleLangChange(code)}
                        className={`h-12 rounded-xl border text-sm font-semibold transition ${
                          lang === code
                            ? "border-ok bg-[#eefaf6] text-ok"
                            : "border-line bg-white text-ink"
                        }`}
                      >
                        {code === "en" ? "English" : "हिन्दी (Hindi)"}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              {t.mobileLabel}
              <div className="flex h-12 items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-accent">
                <span className="flex h-full items-center border-r border-line bg-[#f3f6fa] px-3.5 text-sm font-bold text-ink">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={14}
                  value={mobile}
                  onChange={(e) =>
                    setMobile(sanitizeMobileInput(e.target.value))
                  }
                  placeholder={t.mobilePlaceholder}
                  className="h-full w-full px-3.5 text-base font-normal focus:outline-none"
                />
              </div>
              <span className="text-xs font-normal text-muted">
                {t.mobileHint}
              </span>
            </label>

            <button
              type="submit"
              disabled={!mobileValid || loading}
              className="mt-1 h-12 rounded-xl bg-[linear-gradient(135deg,#12b283,#0c8a66)] text-base font-semibold text-white shadow-[0_8px_20px_#0c8a6644] transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? t.sendingOtp : t.sendOtp}
            </button>

            {mode === "login" &&
              process.env.NODE_ENV === "development" && (
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={loading}
                  className="h-12 rounded-xl border border-line bg-white text-sm font-semibold text-ink transition hover:bg-[#f3f6fa] disabled:opacity-50"
                >
                  {loading ? "Please wait..." : "Try Demo Login"}
                </button>
              )}
          </form>
        ) : (
          <form className="mt-6 grid gap-4" onSubmit={handleVerifyOtp}>
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              {t.otpLabel}
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder={t.otpPlaceholder}
                className="h-12 rounded-xl border border-line px-4 text-center text-xl font-bold tracking-[0.3em] focus:border-accent focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={otp.length !== 6 || loading}
              className="h-12 rounded-xl bg-[linear-gradient(135deg,#12b283,#0c8a66)] text-base font-semibold text-white shadow-[0_8px_20px_#0c8a6644] transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? t.verifyingOtp : t.verifyOtp}
            </button>

            <div className="flex items-center justify-between gap-2 pt-1 text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setErrorMsg(null);
                  setSmsConfigError(null);
                }}
                className="min-h-10 font-semibold text-muted hover:text-ink"
              >
                {t.changeNumber}
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => requestOtp()}
                className="min-h-10 font-semibold text-accent disabled:opacity-50"
              >
                {cooldown > 0 ? `${t.resendIn} ${cooldown}s` : t.resendOtp}
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 border-t border-line pt-4 text-sm text-muted">
          {mode === "login"
            ? t.switchToRegisterPrompt
            : t.switchToLoginPrompt}{" "}
          <Link
            href={mode === "login" ? "/register" : "/login"}
            className="font-semibold text-accent hover:underline"
          >
            {mode === "login" ? t.switchToRegisterLink : t.switchToLoginLink}
          </Link>
        </p>
      </div>
    </main>
  );
}
