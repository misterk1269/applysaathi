"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type StepIndex = 0 | 1 | 2 | 3;

const PORTAL_META = {
  wbp: {
    org: "Police Recruitment Board (DEMO)",
    post: "Constable Recruitment 2027 (Demo)",
    advt: "Advt. No. 03/2027 (Demo)",
    qual: "Class 10 (Madhyamik) or equivalent",
  },
  ssc: {
    org: "Staff Selection Commission (DEMO)",
    post: "Combined Graduate Level Examination 2027 (Demo)",
    advt: "Notice No. CGL/2027 (Demo)",
    qual: "Bachelor's degree from a recognised university",
  },
};

function makeCaptcha() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 })
    .map(() => chars[Math.floor(Math.random() * chars.length)])
    .join("");
}

function MockPortalContent() {
  const searchParams = useSearchParams();
  const examKey = searchParams.get("exam") === "ssc" ? "ssc" : "wbp";
  const applicationId = searchParams.get("applicationId");
  const meta = PORTAL_META[examKey];

  const [loggedIn, setLoggedIn] = useState(false);
  const [regId, setRegId] = useState("DEMO-REG-2027");
  const [captchaCode, setCaptchaCode] = useState("7K2XQ");
  const [captchaInput, setCaptchaInput] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [step, setStep] = useState<StepIndex>(0);
  const [declared, setDeclared] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [autofillLog, setAutofillLog] = useState<string | null>(null);

  const [fields, setFields] = useState<Record<string, string>>({
    full_name: "",
    father_name: "",
    mother_name: "",
    dob: "",
    gender: "",
    category: "",
    mobile_number: "",
    email: "",
    address: "",
    district: "",
    pincode: "",
    qualification: "",
    board: "",
    passing_year: "",
    percentage: "",
  });

  useEffect(() => {
    setCaptchaCode(makeCaptcha());
  }, []);

  // Listen for messages from the ApplySaathi Chrome Extension content script
  useEffect(() => {
    function onWindowMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "APPLYSAATHI_EXTENSION_FILL" && event.data.data) {
        setFields((prev) => ({ ...prev, ...event.data.data }));
        setAutofillLog("Filled matching fields via ApplySaathi Chrome Extension. Please review every field manually.");
      }
    }
    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  }, []);

  function handlePortalLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!regId.trim()) {
      setLoginError("Enter a demo Registration ID.");
      return;
    }
    // Never auto-bypass CAPTCHA: user must type the shown code manually
    if (captchaInput.trim().toUpperCase() !== captchaCode) {
      setLoginError("Security code does not match. Type the exact characters shown.");
      return;
    }
    setLoginError(null);
    setLoggedIn(true);
  }

  async function handleFillFromSavedProfile() {
    setAutofillLog(null);
    try {
      const stagedRaw = localStorage.getItem("as_autofill_payload");
      if (stagedRaw) {
        const staged = JSON.parse(stagedRaw) as { data?: Record<string, string> };
        if (staged.data) {
          setFields((prev) => ({ ...prev, ...staged.data }));
          setAutofillLog(
            "Filled matching fields from your staged ApplySaathi draft. Please review every field before submitting.",
          );
          return;
        }
      }
      const profile = await apiFetch<Record<string, string | null>>("/api/profile");
      setFields((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next)) {
          if (profile[k]) next[k] = String(profile[k]);
        }
        return next;
      });
      setAutofillLog("Filled matching fields from your saved ApplySaathi profile.");
    } catch {
      setAutofillLog("Sign in to ApplySaathi first or use the Chrome Extension to autofill.");
    }
  }

  async function handleManualSubmit() {
    if (!declared) return;
    const ackNo = `DEMO-2027-${Math.floor(1000 + Math.random() * 9000)}`;
    if (applicationId) {
      try {
        await apiFetch(`/api/applications/${applicationId}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "submitted_demo",
            application_data: { ...fields, demo_ack_no: ackNo },
          }),
        });
      } catch {
        // Still show demo acknowledgement locally if unauthenticated in standalone mock tab
      }
    }
    setSubmittedRef(ackNo);
  }

  return (
    <div className="min-h-screen bg-[#f3f5f8]">
      <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-950">
        MOCK GOVERNMENT PORTAL (DEMO ONLY) — Not a real government website. CAPTCHA and final submit always remain manual.
      </div>

      <header className="border-b border-line bg-white px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {meta.advt}
            </p>
            <h1 className="text-xl font-extrabold text-ink">{meta.org}</h1>
            <p className="text-sm text-muted">{meta.post}</p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-xs font-semibold text-ink hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to ApplySaathi</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
        {!loggedIn ? (
          <div className="grid gap-6 md:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-2xl border border-line bg-white p-6">
              <h2 className="text-base font-bold text-ink">
                Recruitment Notice Summary (Demo)
              </h2>
              <dl className="mt-4 divide-y divide-line text-sm">
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Post</dt>
                  <dd className="font-semibold text-ink">{meta.post}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Qualification</dt>
                  <dd className="font-semibold text-ink">{meta.qual}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-muted">Last Date</dt>
                  <dd className="font-semibold text-ink">30 Apr 2027</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-line bg-white p-6">
              <h2 className="text-base font-bold text-ink">
                Candidate Portal Login (Manual CAPTCHA)
              </h2>
              <form onSubmit={handlePortalLogin} className="mt-4 space-y-4">
                <label className="grid gap-1 text-xs font-bold text-ink">
                  Demo Registration ID
                  <input
                    type="text"
                    value={regId}
                    onChange={(e) => setRegId(e.target.value)}
                    className="h-10 rounded-lg border border-line px-3 text-sm font-normal"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-ink">
                    Enter Security Code (CAPTCHA)
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="select-none rounded-lg border border-line bg-slate-100 px-4 py-2 font-mono text-lg font-extrabold tracking-[0.25em] text-ink">
                      {captchaCode}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCaptchaCode(makeCaptcha())}
                      aria-label="Refresh CAPTCHA"
                      className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-white text-ink"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={captchaInput}
                    onChange={(e) => setCaptchaInput(e.target.value)}
                    placeholder="Type code shown above"
                    className="h-10 w-full rounded-lg border border-line px-3 text-sm"
                  />
                </div>

                {loginError && (
                  <p className="text-xs font-semibold text-rose-700">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  className="h-11 w-full rounded-lg bg-ink text-sm font-semibold text-white hover:bg-ink-2"
                >
                  Login to Mock Form
                </button>
              </form>
            </section>
          </div>
        ) : submittedRef ? (
          <section className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-12 w-12 text-ok" />
            <h2 className="mt-3 text-2xl font-extrabold text-ink">
              Demo Application Confirmed
            </h2>
            <p className="mt-2 text-sm text-muted">
              Mock Reference No: <strong className="text-ink">{submittedRef}</strong>
            </p>
            <p className="mt-3 text-xs text-muted">
              This was a safe local demonstration. No real government portal was
              contacted.
            </p>
            <Link
              href="/applications"
              className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-ink px-5 text-sm font-semibold text-white"
            >
              View in Application Center
            </Link>
          </section>
        ) : (
          <div className="space-y-5">
            {/* ApplySaathi Assistant Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ok bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-ok text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">
                    ApplySaathi Guided Autofill Ready
                  </p>
                  <p className="text-xs text-muted">
                    {autofillLog ||
                      "Click Fill Saved Details or use the Chrome Extension popup. Review every field manually."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleFillFromSavedProfile}
                className="min-h-10 rounded-xl bg-ok px-4 text-xs font-semibold text-white hover:bg-[#0a7556]"
              >
                Fill Matching Fields
              </button>
            </div>

            {/* Step Tabs */}
            <div className="grid grid-cols-4 gap-2">
              {["1. Personal", "2. Address", "3. Education", "4. Review & Submit"].map(
                (label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(idx as StepIndex)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                      step === idx
                        ? "border-ink bg-ink text-white"
                        : "border-line bg-white text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ),
              )}
            </div>

            <div className="rounded-2xl border border-line bg-white p-6">
              {step === 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    ["full_name", "Candidate's Name"],
                    ["father_name", "Father's Name"],
                    ["mother_name", "Mother's Name"],
                    ["dob", "Date of Birth (YYYY-MM-DD)"],
                    ["gender", "Gender"],
                    ["category", "Category"],
                    ["mobile_number", "Mobile Number"],
                    ["email", "Email"],
                  ].map(([id, label]) => (
                    <label key={id} className="grid gap-1 text-xs font-bold text-ink">
                      {label}
                      <input
                        id={id}
                        name={id}
                        value={fields[id] || ""}
                        onChange={(e) =>
                          setFields((p) => ({ ...p, [id]: e.target.value }))
                        }
                        className="h-10 rounded-lg border border-line px-3 text-sm font-normal"
                      />
                    </label>
                  ))}
                </div>
              )}

              {step === 1 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    ["address", "Village / Town, Post Office"],
                    ["district", "District"],
                    ["pincode", "PIN Code"],
                  ].map(([id, label]) => (
                    <label key={id} className="grid gap-1 text-xs font-bold text-ink">
                      {label}
                      <input
                        id={id}
                        name={id}
                        value={fields[id] || ""}
                        onChange={(e) =>
                          setFields((p) => ({ ...p, [id]: e.target.value }))
                        }
                        className="h-10 rounded-lg border border-line px-3 text-sm font-normal"
                      />
                    </label>
                  ))}
                </div>
              )}

              {step === 2 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    ["qualification", "Highest Qualification"],
                    ["board", "Board / University"],
                    ["passing_year", "Passing Year"],
                    ["percentage", "Percentage"],
                  ].map(([id, label]) => (
                    <label key={id} className="grid gap-1 text-xs font-bold text-ink">
                      {label}
                      <input
                        id={id}
                        name={id}
                        value={fields[id] || ""}
                        onChange={(e) =>
                          setFields((p) => ({ ...p, [id]: e.target.value }))
                        }
                        className="h-10 rounded-lg border border-line px-3 text-sm font-normal"
                      />
                    </label>
                  ))}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Verify every value below. ApplySaathi never presses Submit automatically—you confirm and submit manually.
                    </span>
                  </div>

                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    {Object.entries(fields).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex justify-between rounded-lg border border-line px-3 py-2"
                      >
                        <dt className="text-xs text-muted">{k}</dt>
                        <dd className="text-xs font-bold text-ink">
                          {v || (
                            <span className="inline-flex items-center gap-1 text-rose-700">
                              <AlertCircle className="h-3 w-3" /> Missing
                            </span>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={declared}
                      onChange={(e) => setDeclared(e.target.checked)}
                      className="h-4 w-4 accent-ok"
                    />
                    <span>
                      I have reviewed all entered details and confirm this demo submission.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!declared}
                    onClick={handleManualSubmit}
                    className="h-11 rounded-xl bg-ok px-6 text-sm font-semibold text-white hover:bg-[#0a7556] disabled:opacity-50"
                  >
                    Submit Demo Application (User Action)
                  </button>
                </div>
              )}

              <div className="mt-6 flex justify-between border-t border-line pt-4">
                <button
                  type="button"
                  disabled={step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1) as StepIndex)}
                  className="rounded-lg border border-line px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                >
                  Previous
                </button>
                {step < 3 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(3, s + 1) as StepIndex)}
                    className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save & Next
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function MockPortalPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading mock portal...</div>}>
      <MockPortalContent />
    </Suspense>
  );
}
