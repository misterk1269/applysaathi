import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  FileScan,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { LANG_COOKIE, MESSAGES, normalizeLang } from "@/lib/i18n";
import { createClient } from "@/utils/supabase/server";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const supabaseReady = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

  if (supabaseReady) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  const params = await searchParams;
  const cookieStore = await cookies();
  const lang = normalizeLang(
    params.lang ?? cookieStore.get(LANG_COOKIE)?.value,
  );
  const t = MESSAGES[lang];

  const features =
    lang === "hi"
      ? [
          {
            icon: FileScan,
            title: "मार्कशीट से ऑटो-फिल (OCR)",
            desc: "मार्कशीट अपलोड करें — नाम, माता-पिता का नाम, बोर्ड और अंक निकलकर पुष्टि के लिए तैयार रहते हैं।",
          },
          {
            icon: MessageSquareText,
            title: "हिन्दी और English AI साथी",
            desc: "फॉर्म के कठिन शब्द जैसे Domicile या OBC-NCL आसान भाषा में समझें।",
          },
          {
            icon: ShieldCheck,
            title: "सही पात्रता जाँच",
            desc: "आयु सीमा, योग्यता और श्रेणी के आधार पर बिना किसी झूठे दावे के स्पष्ट जाँच।",
          },
          {
            icon: Lock,
            title: "सुरक्षित प्राइवेट स्टोरेज",
            desc: "आपके दस्तावेज़ प्राइवेट बकेट में रहते हैं और फाइनल सबमिट हमेशा आपके हाथ में होता है।",
          },
        ]
      : [
          {
            icon: FileScan,
            title: "Marksheet OCR with Review",
            desc: "Upload your marksheet once. Extracted values are color-coded (Green, Yellow, Red) and never silently overwrite verified details.",
          },
          {
            icon: MessageSquareText,
            title: "Hindi & English AI Assistant",
            desc: "Ask questions about eligibility, category certificates, or form fields in simple everyday language.",
          },
          {
            icon: ShieldCheck,
            title: "Transparent Eligibility Checks",
            desc: "Checks age cutoff, qualification rank, and category relaxation rules—never inventing official notices.",
          },
          {
            icon: Lock,
            title: "Private Storage & User Control",
            desc: "Documents stay inside Supabase private storage with signed URLs. You always review and submit manually.",
          },
        ];

  return (
    <div className="min-h-[calc(100dvh-3px)] bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#19c08f,#0a5f58)] text-lg font-extrabold text-white shadow-sm">
            A
          </div>
          <div>
            <p className="text-xl font-extrabold tracking-tight text-ink">
              Apply<span className="text-ok">Saathi</span>
            </p>
            <p className="text-xs font-medium text-muted">{t.brandSub}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="inline-flex rounded-full border border-line bg-white p-1"
            role="group"
            aria-label={t.preferredLangLabel}
          >
            <Link
              href="/?lang=en"
              className={`inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold transition ${
                lang === "en" ? "bg-ink text-white" : "text-muted hover:text-ink"
              }`}
            >
              {t.langEnglish}
            </Link>
            <Link
              href="/?lang=hi"
              className={`inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold transition ${
                lang === "hi" ? "bg-ink text-white" : "text-muted hover:text-ink"
              }`}
            >
              {t.langHindi}
            </Link>
          </div>
          <Link
            href="/login"
            className="hidden min-h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:bg-slate-50 sm:inline-flex"
          >
            {t.loginBtn}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="mt-4 grid items-center gap-10 rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-10 lg:mt-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              <span>{t.usp}</span>
            </div>

            <h1 className="mt-5 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#41536b] sm:text-lg">
              {t.heroSubtitle}
            </p>

            <ol className="mt-6 grid gap-3 text-sm sm:text-[15px]">
              {t.heroSteps.map((item, idx) => (
                <li
                  key={item}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-[#f8fafc] px-4 py-3 text-ink"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ok text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-line bg-[#f8fafc] p-6 sm:p-8">
            <h2 className="text-xl font-bold text-ink">{t.getStarted}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t.getStartedSub}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ok text-base font-semibold text-white shadow-sm transition hover:bg-[#0a7556]"
              >
                <span>{t.registerBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-line bg-white text-base font-semibold text-ink transition hover:bg-slate-50"
              >
                {t.loginBtn}
              </Link>
              <Link
                href="/mock-portal"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-dashed border-line bg-white/70 text-sm font-semibold text-accent transition hover:bg-white"
              >
                {lang === "hi"
                  ? "डेमो सरकारी पोर्टल देखें"
                  : "Preview Mock Government Portal"}
              </Link>
            </div>
            {!supabaseReady && (
              <p className="mt-4 text-xs leading-relaxed text-saffron">
                {t.envMissing}
              </p>
            )}
          </div>
        </section>

        {/* Features Grid */}
        <section className="mt-12">
          <h2 className="text-xl font-extrabold text-ink sm:text-2xl">
            {lang === "hi"
              ? "उम्मीदवारों के लिए मुख्य सुविधाएँ"
              : "Built for clarity, accuracy, and trust"}
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-line bg-white p-5 shadow-xs transition hover:border-ink/20"
              >
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-ink">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="mt-4 text-base font-bold text-ink">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust & Safety */}
        <section className="mt-12 rounded-3xl border border-line bg-ink p-6 text-white sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <UserCheck className="h-4 w-4" aria-hidden />
                <span>
                  {lang === "hi"
                    ? "गोपनीयता और सुरक्षा"
                    : "Privacy & Responsible AI Guardrails"}
                </span>
              </div>
              <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                {lang === "hi"
                  ? "हम कभी भी बिना आपकी अनुमति के फॉर्म सबमिट नहीं करते"
                  : "No automatic final submission, no CAPTCHA bypass, no hidden data sharing"}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {lang === "hi"
                  ? "ApplySaathi आपकी जानकारी केवल आपके खाते में सुरक्षित रखता है। हर OCR डेटा की पुष्टि आप खुद करते हैं, और किसी भी सरकारी पोर्टल पर अंतिम सबमिट हमेशा उम्मीदवार स्वयं करता है।"
                  : "ApplySaathi keeps your files in private Supabase storage scoped to your account. You confirm every extracted field, and you always complete CAPTCHA, OTP, and final submission yourself."}
              </p>
            </div>
            <div className="grid shrink-0 gap-2 text-sm text-emerald-200">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Row Level Security (RLS) enforced
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Private storage with short-lived URLs
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Explicit consent before sensitive uploads
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
