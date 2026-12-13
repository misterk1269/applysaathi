"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AssistantDock } from "@/components/AssistantDock";
import { apiFetch } from "@/lib/api";
import { LANG_COOKIE, normalizeLang, type Lang } from "@/lib/i18n";
import type { DocumentItem } from "@/lib/types";
import { DOCUMENTS_CHANGED_EVENT } from "@/lib/upload-document";

type StepIndex = 0 | 1 | 2 | 3 | 4;

const STEP_FIELDS: Array<Array<[string, string]>> = [
  [
    ["full_name", "Candidate's Name"],
    ["father_name", "Father's Name"],
    ["mother_name", "Mother's Name"],
    ["dob", "Date of Birth (YYYY-MM-DD)"],
    ["gender", "Gender"],
    ["category", "Category"],
    ["mobile_number", "Mobile Number"],
    ["email", "Email"],
  ],
  [
    ["address", "Village / Town, Post Office"],
    ["district", "District"],
    ["pincode", "PIN Code"],
  ],
  [
    ["qualification", "Highest Qualification"],
    ["board", "Board / University"],
    ["passing_year", "Passing Year"],
    ["percentage", "Percentage"],
  ],
];

const DOC_SLOTS = [
  { type: "photo", label: "Passport Photograph" },
  { type: "signature", label: "Signature" },
  { type: "marksheet", label: "Marksheet / Passing Certificate" },
  { type: "caste_certificate", label: "Caste / Category Certificate (if applicable)" },
  { type: "domicile_certificate", label: "Domicile Certificate (if applicable)" },
];

interface Attachment {
  url: string | null;
  name: string;
  isPdf: boolean;
  progress: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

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
  const [filling, setFilling] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Record<string, Attachment>>({});
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  // Har naya run purane run ko cancel kar deta hai
  const runRef = useRef(0);
  const pendingData = useRef<Record<string, string> | null>(null);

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

  useEffect(() => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`));
    setLang(normalizeLang(match?.[1]));
    // Extension ko batao ki is page par live autofill hai, direct DOM fill na kare
    document.documentElement.dataset.applysaathiLive = "1";
    return () => {
      delete document.documentElement.dataset.applysaathiLive;
      runRef.current += 1;
    };
  }, []);

  const formVisible = loggedIn && !submittedRef;

  // Listen for messages from the ApplySaathi Chrome Extension content script
  useEffect(() => {
    function onWindowMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "APPLYSAATHI_EXTENSION_FILL" && event.data.data) {
        if (formVisible) {
          void runAutofill(event.data.data);
        } else {
          pendingData.current = event.data.data;
          setLoginError("Details received. Type the security code and log in to watch them fill.");
        }
      }
    }
    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  });

  // Manual login ke baad: draft se aaye ho to live autofill apne aap shuru
  useEffect(() => {
    if (!loggedIn) return;
    if (pendingData.current) {
      void runAutofill(pendingData.current);
      pendingData.current = null;
    } else if (applicationId) {
      void handleFillFromSavedProfile();
    }
    // sirf login par ek baar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  // Chatbot ke "+" se upload hua document form par turant attach ho
  useEffect(() => {
    if (!formVisible) return;
    async function onChanged() {
      const docs = await loadDocuments();
      setStep(3);
      for (const doc of docs) void attachDocument(doc, runRef.current);
    }
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DOCUMENTS_CHANGED_EVENT, onChanged);
  });

  async function loadDocuments(): Promise<DocumentItem[]> {
    try {
      const res = await apiFetch<{ documents: DocumentItem[] }>("/api/documents");
      return (res.documents || []).filter((d) => DOC_SLOTS.some((s) => s.type === d.document_type));
    } catch {
      return [];
    }
  }

  async function attachDocument(doc: DocumentItem, run: number) {
    const type = doc.document_type;
    const ext = doc.file_path.split(".").pop()?.toLowerCase() || "jpg";
    const base = {
      url: doc.signed_url || null,
      name: `${type}.${ext}`,
      isPdf: ext === "pdf",
    };
    for (let progress = 0; progress <= 100; progress += 10) {
      if (run !== runRef.current) return;
      setAttachments((prev) => ({ ...prev, [type]: { ...base, progress } }));
      await sleep(70);
    }
  }

  function chooseFile(type: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAttachments((prev) => ({
      ...prev,
      [type]: {
        url: URL.createObjectURL(file),
        name: file.name,
        isPdf: file.type === "application/pdf",
        progress: 100,
      },
    }));
  }

  /** Form ko aankhon ke saamne ek-ek field bharta hai. CAPTCHA, declaration aur Submit kabhi nahi. */
  async function runAutofill(data: Record<string, unknown>) {
    const run = ++runRef.current;
    const stopped = () => run !== runRef.current;
    setFilling(true);
    setDeclared(false);

    for (let s = 0; s < STEP_FIELDS.length; s++) {
      setStep(s as StepIndex);
      await sleep(500);
      for (const [id, label] of STEP_FIELDS[s]) {
        if (stopped()) return;
        const value = data[id] ? String(data[id]) : "";
        if (!value) continue;
        setActiveId(id);
        setAutofillLog(`Filling: ${label}`);
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
        const delay = Math.min(60, 700 / value.length);
        for (let i = 1; i <= value.length; i++) {
          if (stopped()) return;
          setFields((p) => ({ ...p, [id]: value.slice(0, i) }));
          await sleep(delay);
        }
        await sleep(200);
      }
    }

    setStep(3);
    setActiveId(null);
    setAutofillLog("Fetching your uploaded photo and documents...");
    const docs = await loadDocuments();
    await sleep(400);
    for (const slot of DOC_SLOTS) {
      if (stopped()) return;
      const doc = docs.find((d) => d.document_type === slot.type);
      if (!doc) continue;
      setActiveId(slot.type);
      setAutofillLog(`Attaching: ${slot.label}`);
      document.getElementById(`doc-${slot.type}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      await attachDocument(doc, run);
      await sleep(350);
    }
    if (stopped()) return;

    await sleep(900);
    if (stopped()) return;
    setActiveId(null);
    setFilling(false);
    setStep(4);
    const missingDocs = DOC_SLOTS.slice(0, 3)
      .filter((s) => !docs.some((d) => d.document_type === s.type))
      .map((s) => s.label);
    setAutofillLog(
      missingDocs.length
        ? `Filled. Still not uploaded: ${missingDocs.join(", ")}. Use the + button in the assistant.`
        : "Filled and attached. Please review everything, then submit yourself.",
    );
  }

  function stopAutofill() {
    runRef.current += 1;
    setFilling(false);
    setActiveId(null);
    setAutofillLog("Autofill stopped. You can continue manually.");
  }

  function fillFromChat(data: Record<string, unknown>) {
    if (!formVisible) return [];
    const filled = Object.entries(data).filter(([k]) => k in fields);
    setFields((p) => ({ ...p, ...Object.fromEntries(filled.map(([k, v]) => [k, String(v)])) }));
    return filled.map(([k]) => k);
  }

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
        const staged = JSON.parse(stagedRaw) as {
          applicationId?: string;
          data?: Record<string, string>;
        };
        if (staged.data && (!applicationId || staged.applicationId === applicationId)) {
          await runAutofill(staged.data);
          return;
        }
      }
      await runAutofill(await apiFetch<Record<string, string | null>>("/api/profile"));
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
    <div className="min-h-screen bg-[#f3f5f8] xl:flex">
      <div className="min-w-0 flex-1">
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
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ok bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-ok text-white">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">
                    ApplySaathi Guided Autofill Ready
                  </p>
                  <p className="text-xs text-muted" aria-live="polite">
                    {autofillLog ||
                      "Click Fill Matching Fields to watch the form fill itself. Review every field manually."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={filling ? stopAutofill : handleFillFromSavedProfile}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white ${
                  filling ? "bg-rose-600 hover:bg-rose-700" : "bg-ok hover:bg-[#0a7556]"
                }`}
              >
                {filling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {filling ? "Stop" : "Fill Matching Fields"}
              </button>
            </div>

            {/* Step Tabs */}
            <div className="grid grid-cols-5 gap-2">
              {["1. Personal", "2. Address", "3. Education", "4. Documents", "5. Review & Submit"].map(
                (label, idx) => (
                  <button
                    key={label}
                    type="button"
                    disabled={filling}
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
              {step < 3 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {STEP_FIELDS[step].map(([id, label]) => (
                    <label key={id} className="grid gap-1 text-xs font-bold text-ink">
                      {label}
                      <input
                        id={id}
                        name={id}
                        value={fields[id] || ""}
                        readOnly={filling}
                        onFocus={() => setFocusedField(id)}
                        onChange={(e) =>
                          setFields((p) => ({ ...p, [id]: e.target.value }))
                        }
                        className={`h-10 rounded-lg border px-3 text-sm font-normal transition ${
                          activeId === id
                            ? "border-ok bg-emerald-50 ring-2 ring-ok"
                            : "border-line"
                        }`}
                      />
                    </label>
                  ))}
                </div>
              )}

              {step === 3 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {DOC_SLOTS.map(({ type, label }) => {
                    const file = attachments[type];
                    return (
                      <div
                        key={type}
                        id={`doc-${type}`}
                        className={`rounded-xl border p-3 transition ${
                          activeId === type ? "border-ok bg-emerald-50 ring-2 ring-ok" : "border-line"
                        }`}
                      >
                        <p className="text-xs font-bold text-ink">{label}</p>
                        <div className="mt-2 flex h-28 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-[#f8fafc]">
                          {!file ? (
                            <span className="text-xs text-muted">No file attached</span>
                          ) : file.progress < 100 ? (
                            <div className="w-2/3">
                              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                                <div className="h-full bg-ok" style={{ width: `${file.progress}%` }} />
                              </div>
                              <p className="mt-1 text-center text-[11px] text-muted">
                                Uploading {file.progress}%
                              </p>
                            </div>
                          ) : file.isPdf || !file.url ? (
                            <FileText className="h-10 w-10 text-muted" />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={file.url} alt={label} className="h-full w-full object-contain" />
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-[11px] text-muted">
                            {file && file.progress === 100 ? `✅ ${file.name}` : ""}
                          </span>
                          <label className="shrink-0 cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink">
                            Choose File
                            <input
                              type="file"
                              accept="image/jpeg,image/png,application/pdf"
                              className="hidden"
                              disabled={filling}
                              onChange={(e) => chooseFile(type, e)}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {step === 4 && (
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

                  <div className="flex flex-wrap gap-2 text-xs">
                    {DOC_SLOTS.slice(0, 3).map(({ type, label }) => (
                      <span
                        key={type}
                        className={`rounded-full border px-3 py-1 font-semibold ${
                          attachments[type]
                            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                        }`}
                      >
                        {label}: {attachments[type] ? "Attached" : "Missing"}
                      </span>
                    ))}
                  </div>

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
                  disabled={filling || step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1) as StepIndex)}
                  className="rounded-lg border border-line px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                >
                  Previous
                </button>
                {step < 4 && (
                  <button
                    type="button"
                    disabled={filling}
                    onClick={() => setStep((s) => Math.min(4, s + 1) as StepIndex)}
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
      <AssistantDock
        lang={lang}
        focusedField={focusedField}
        onFields={fillFromChat}
      />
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
