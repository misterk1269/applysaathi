"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Briefcase,
  Check,
  MessageSquare,
  Mic,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DocumentUploadButton } from "@/components/DocumentUploadButton";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import { FIELD_LABELS } from "@/lib/i18n";
import type { ChatApiResponse, JobItem } from "@/lib/types";

interface JobCard {
  id: string;
  title?: string | null;
  organization?: string | null;
  last_date?: string | null;
  qualification?: string | null;
}

type ChatResponseWithCards = ChatApiResponse & { job_cards?: JobCard[] };

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  isFallback?: boolean;
  needsConfirmation?: Array<{ field: string; value: string; confidence: number }>;
  ambiguous?: Array<{ field: string; options: string[] }>;
  jobCards?: JobCard[];
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

export default function ChatPage() {
  const router = useRouter();
  const { lang, setLang, profile, refreshProfile } = useAppContext();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [input, setInput] = useState("");
  const [pendingField, setPendingField] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTurns([
      {
        role: "assistant",
        text:
          lang === "hi"
            ? "नमस्ते! मैं ApplySaathi AI हूँ। अपनी जानकारी बताएं या किसी सरकारी फॉर्म या दस्तावेज़ से जुड़ा सवाल पूछें।"
            : "Hello! I am ApplySaathi AI. Share your details or ask any question about your profile, documents, or government job forms.",
      },
    ]);
    setSuggestedPrompts(
      lang === "hi"
        ? [
            "मेरी प्रोफ़ाइल में क्या-क्या जानकारी बाकी है?",
            "OBC-NCL और General में क्या अंतर है?",
            "निवास प्रमाण पत्र (Domicile) क्या होता है?",
          ]
        : [
            "Which details are missing from my profile?",
            "What is the difference between OBC-NCL and OBC?",
            "What is a Domicile Certificate?",
          ],
    );
  }, [lang]);

  useEffect(() => {
    async function loadJobs() {
      try {
        const res = await apiFetch<{ jobs: JobItem[] }>("/api/jobs");
        setJobs(res.jobs || []);
      } catch {
        // Jobs optional for general chat
      }
    }
    void loadJobs();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function sendMessage(textOverride?: string) {
    const msg = (textOverride ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    setTurns((prev) => [...prev, { role: "user", text: msg }]);
    setSending(true);

    try {
      const history = turns.slice(-6).map((t) => ({
        user: t.role === "user" ? t.text : "",
        answer: t.role === "assistant" ? t.text : "",
      }));
      const res = await apiFetch<ChatResponseWithCards>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: msg,
          lang,
          job_id: selectedJobId || null,
          pending_field: pendingField,
          history,
        }),
      });

      setAiConfigured(res.ai_configured);
      setPendingField(res.pending_field);
      if (res.suggested_prompts?.length) {
        setSuggestedPrompts(res.suggested_prompts);
      }

      if (Object.keys(res.extracted_fields || {}).length > 0) {
        await apiFetch("/api/profile", {
          method: "PUT",
          body: JSON.stringify(res.extracted_fields),
        });
        await refreshProfile();
      }

      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          isFallback: res.is_fallback,
          needsConfirmation: res.needs_confirmation,
          ambiguous: res.ambiguous,
          jobCards: res.job_cards,
        },
      ]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          isFallback: true,
          text:
            err instanceof Error
              ? err.message
              : "Unable to reach the AI assistant right now.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function confirmExtractedField(field: string, value: string) {
    await apiFetch("/api/profile", {
      method: "PUT",
      body: JSON.stringify({ [field]: value }),
    });
    await refreshProfile();
    setTurns((prev) => [
      ...prev,
      {
        role: "assistant",
        text:
          lang === "hi"
            ? `${FIELD_LABELS.hi[field] || field} प्रोफ़ाइल में सेव हो गया: ${value}`
            : `Saved ${FIELD_LABELS.en[field] || field}: ${value}`,
      },
    ]);
  }

  function pushNote(text: string) {
    setTurns((prev) => [...prev, { role: "assistant", text }]);
  }

  function toggleVoice() {
    if (listening && recRef.current) {
      recRef.current.stop();
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      pushNote(
        lang === "hi"
          ? "इस ब्राउज़र में वॉइस इनपुट सपोर्ट नहीं है। कृपया Chrome या Edge इस्तेमाल करें।"
          : "Voice input is not supported in this browser. Please use Chrome or Edge.",
      );
      return;
    }

    const rec = new SR();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const joined = Array.from(e.results)
        .map((r) => r[0]?.transcript || "")
        .join(" ");
      setInput(joined);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    rec.onerror = (e) => {
      setListening(false);
      recRef.current = null;
      const code = e?.error || "unknown";
      let msg: string;
      if (code === "not-allowed" || code === "service-not-allowed") {
        msg =
          lang === "hi"
            ? "माइक की अनुमति बंद है। ब्राउज़र के एड्रेस बार में लॉक/माइक आइकन पर क्लिक करके Microphone को Allow करें।"
            : "Microphone permission is blocked. Click the lock/mic icon in the address bar and set Microphone to Allow.";
      } else if (code === "no-speech") {
        msg =
          lang === "hi"
            ? "कोई आवाज़ नहीं सुनाई दी। माइक दबाकर फिर से बोलें।"
            : "No speech was detected. Tap the mic and try speaking again.";
      } else if (code === "audio-capture") {
        msg =
          lang === "hi"
            ? "माइक्रोफ़ोन नहीं मिला। कंप्यूटर की साउंड सेटिंग में माइक चेक करें।"
            : "No microphone found. Check your microphone in system sound settings.";
      } else if (code === "network") {
        msg =
          lang === "hi"
            ? "वॉइस सर्विस से कनेक्ट नहीं हो पाया। इंटरनेट चेक करें (Chrome/Edge में ही चलता है)।"
            : "Could not reach the speech service. Check your internet (works in Chrome/Edge only).";
      } else if (code !== "aborted") {
        msg = `Voice input error: ${code}`;
      } else {
        return;
      }
      pushNote(msg);
    };

    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      recRef.current = null;
    }
  }

  function chatAboutJob(card: JobCard) {
    setSelectedJobId(card.id);
    setTurns((prev) => [
      ...prev,
      {
        role: "assistant",
        text:
          lang === "hi"
            ? `ठीक है, अब हम "${card.title}" के बारे में बात करेंगे। इसकी योग्यता, दस्तावेज़ या फॉर्म के बारे में पूछें।`
            : `Okay, we'll talk about "${card.title}" now. Ask about eligibility, documents or the form.`,
      },
    ]);
  }

  // Card ke button se seedha us exam ka form: draft banao, phir form page par jao
  async function applyForJob(card: JobCard) {
    if (applyingId) return;
    setApplyingId(card.id);
    try {
      const res = await apiFetch<{ application: { id: string } }>("/api/applications", {
        method: "POST",
        body: JSON.stringify({ job_id: card.id, status: "draft" }),
      });
      router.push(`/apply/${card.id}?applicationId=${res.application.id}`);
    } catch (err) {
      setApplyingId(null);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          isFallback: true,
          text:
            err instanceof Error
              ? err.message
              : lang === "hi"
                ? "फॉर्म नहीं खुल पाया। फिर से कोशिश करें।"
                : "Could not open the form. Please try again.",
        },
      ]);
    }
  }

  const labels = FIELD_LABELS[lang];

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
      assistant={false}
    >
      <div className="mx-auto flex h-[calc(100dvh-11rem)] max-w-4xl flex-col gap-4 lg:h-[calc(100dvh-8rem)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-ink sm:text-2xl">
              {lang === "hi" ? "ApplySaathi AI सहायक" : "ApplySaathi AI Assistant"}
            </h1>
            <p className="text-xs text-muted">
              {lang === "hi"
                ? "आपकी प्रोफ़ाइल और चुनी गई नौकरी के अनुसार हिन्दी व English में सहायता"
                : "Profile-aware and job-specific guidance in Hindi and English"}
            </p>
          </div>

          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            aria-label="Job context"
            className="h-10 max-w-xs rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink"
          >
            <option value="">
              {lang === "hi" ? "सामान्य प्रोफ़ाइल सहायता" : "General profile assistance"}
            </option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        {aiConfigured === false && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {lang === "hi"
                ? "backend/.env में GEMINI_API_KEY सेट नहीं है। अभी केवल नियम-आधारित फॉलबैक उत्तर चल रहा है।"
                : "GEMINI_API_KEY is not configured in backend/.env. Responses below are clearly marked rule-based fallback, not Gemini AI."}
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-line bg-white p-4 shadow-xs sm:p-5">
          {turns.map((turn, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                turn.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  turn.role === "user"
                    ? "bg-ok text-white"
                    : "border border-line bg-[#f8fafc] text-ink"
                }`}
              >
                {turn.isFallback && (
                  <div className="mb-1.5">
                    <StatusBadge
                      variant="yellow"
                      label={lang === "hi" ? "नियम-आधारित फॉलबैक" : "Rule-based fallback"}
                    />
                  </div>
                )}
                {turn.text}
              </div>

              {turn.jobCards && turn.jobCards.length > 0 && (
                <div className="mt-2 grid w-full max-w-[85%] gap-2 sm:grid-cols-2">
                  {turn.jobCards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-xl border border-line bg-white p-3 shadow-xs"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-ok">
                          <Briefcase className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-snug text-ink">
                            {card.title}
                          </p>
                          {card.organization && (
                            <p className="text-xs text-muted">{card.organization}</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 space-y-0.5 text-xs text-muted">
                        {card.qualification && (
                          <p>
                            {lang === "hi" ? "योग्यता: " : "Qualification: "}
                            {card.qualification}
                          </p>
                        )}
                        {card.last_date && (
                          <p>
                            {lang === "hi" ? "अंतिम तिथि: " : "Last date: "}
                            {card.last_date}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => chatAboutJob(card)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-ok hover:text-ok"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          {lang === "hi" ? "इस जॉब पर चैट" : "Chat about this"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void applyForJob(card)}
                          disabled={applyingId !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-ok px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0a7556] disabled:opacity-60"
                        >
                          {applyingId === card.id
                            ? lang === "hi"
                              ? "खुल रहा है..."
                              : "Opening..."
                            : lang === "hi"
                              ? "फॉर्म खोलें"
                              : "Open form"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {turn.needsConfirmation && turn.needsConfirmation.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {turn.needsConfirmation.map((item) => (
                    <button
                      key={`${item.field}-${item.value}`}
                      type="button"
                      onClick={() => confirmExtractedField(item.field, item.value)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {labels[item.field] || item.field}: {item.value}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {turn.ambiguous && turn.ambiguous.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {turn.ambiguous.flatMap((amb) =>
                    amb.options.map((opt) => (
                      <button
                        key={`${amb.field}-${opt}`}
                        type="button"
                        onClick={() => confirmExtractedField(amb.field, opt)}
                        className="rounded-full border border-accent/40 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-blue-100"
                      >
                        {labels[amb.field] || amb.field}: {opt}
                      </button>
                    )),
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggested Prompts */}
        <div className="flex flex-wrap gap-2">
          {suggestedPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-ok hover:text-ok"
            >
              <Sparkles className="h-3 w-3 text-ok" />
              <span>{prompt}</span>
            </button>
          ))}
        </div>

        {/* Input Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex items-center gap-2 rounded-2xl border border-line bg-white p-2 shadow-xs"
        >
          <DocumentUploadButton lang={lang} onMessage={pushNote} />
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={lang === "hi" ? "बोलकर लिखें" : "Voice input"}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition ${
              listening
                ? "border-rose-500 bg-rose-50 text-rose-700"
                : "border-line text-ink hover:bg-slate-50"
            }`}
          >
            {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              lang === "hi"
                ? "हिन्दी या English में अपना सवाल या विवरण लिखें..."
                : "Type your message or details in English or Hindi..."
            }
            className="h-11 flex-1 px-2 text-sm text-ink focus:outline-none"
          />

          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-ok px-4 text-sm font-semibold text-white hover:bg-[#0a7556] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">
              {sending
                ? lang === "hi"
                  ? "भेज रहा..."
                  : "Sending..."
                : lang === "hi"
                  ? "भेजें"
                  : "Send"}
            </span>
          </button>
        </form>
      </div>
    </AppShell>
  );
}