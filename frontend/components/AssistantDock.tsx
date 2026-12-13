"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, X } from "lucide-react";
import { DocumentUploadButton } from "@/components/DocumentUploadButton";
import { apiFetch } from "@/lib/api";
import { FIELD_LABELS, type Lang } from "@/lib/i18n";

export interface AssistantContext {
  jobId?: string | null;
  focusedField?: string | null;
  /** Form page ho to chat se mili details yahan aati hain; return value = bhare gaye field keys. */
  onFields?: (fields: Record<string, unknown>) => string[];
}

interface Turn {
  role: "user" | "assistant";
  text: string;
  jobs?: Array<{ id: string; title?: string | null }>;
  confirm?: Array<{ field: string; value: string }>;
}

interface Reply {
  answer: string;
  extracted_fields?: Record<string, unknown>;
  needs_confirmation?: Array<{ field: string; value: string }>;
  job_cards?: Array<{ id: string; title?: string | null }>;
}

const TURNS_KEY = "as_dock_turns";
const OPEN_KEY = "as_dock_open";

export function clearAssistantHistory() {
  sessionStorage.removeItem(TURNS_KEY);
}

/** Har portal page ke side mein rehne wala chatbot. Page badalne par bhi baat-cheet bani rehti hai. */
export function AssistantDock({
  lang,
  jobId,
  focusedField,
  onFields,
}: AssistantContext & { lang: Lang }) {
  // null = abhi decide nahi hua (server render)
  const [open, setOpen] = useState<boolean | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const labels = FIELD_LABELS[lang];
  const hi = lang === "hi";

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(TURNS_KEY);
      if (saved) setTurns(JSON.parse(saved) as Turn[]);
    } catch {
      // purani history padh nahi paaye to khaali shuru karo
    }
    const pref = sessionStorage.getItem(OPEN_KEY);
    setOpen(pref ? pref === "1" : window.matchMedia("(min-width: 1280px)").matches);
  }, []);

  useEffect(() => {
    if (turns.length) sessionStorage.setItem(TURNS_KEY, JSON.stringify(turns.slice(-30)));
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, open]);

  function toggle(next: boolean) {
    sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
    setOpen(next);
  }

  function addNote(text: string) {
    setTurns((prev) => [...prev, { role: "assistant", text }]);
  }

  async function saveField(field: string, value: string) {
    try {
      await apiFetch("/api/profile", { method: "PUT", body: JSON.stringify({ [field]: value }) });
      addNote(`✅ ${labels[field] || field} ${hi ? "प्रोफ़ाइल में सेव हो गया" : "saved to profile"}: ${value}`);
    } catch (err) {
      addNote(err instanceof Error ? err.message : "Save failed.");
    }
  }

  async function send(override?: string) {
    const msg = (override ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    const history = turns.slice(-6).map((t) => ({
      user: t.role === "user" ? t.text : "",
      answer: t.role === "assistant" ? t.text : "",
    }));
    setTurns((prev) => [...prev, { role: "user", text: msg }]);
    setSending(true);
    try {
      const note = focusedField ? `[Form field: ${labels[focusedField] || focusedField}] ` : "";
      const res = await apiFetch<Reply>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: note + msg,
          lang,
          job_id: jobId || null,
          pending_field: null,
          history,
        }),
      });
      const filled = onFields?.(res.extracted_fields || {}) ?? [];
      // Form page nahi hai to profile mein save karne se pehle poochho
      const confirm = [
        ...Object.entries(res.extracted_fields || {})
          .filter(([k]) => !filled.includes(k))
          .map(([field, value]) => ({ field, value: String(value) })),
        ...(res.needs_confirmation || []),
      ];
      const names = filled.map((k) => labels[k] || k).join(", ");
      const filledNote = filled.length
        ? hi
          ? `\n\n(फॉर्म में भरा गया: ${names}. सेव करने के लिए "ड्राफ्ट सेव करें" दबाएँ।)`
          : `\n\n(Filled in form: ${names}. Press "Save Draft" to keep it.)`
        : "";
      setTurns((prev) => [
        ...prev,
        { role: "assistant", text: res.answer + filledNote, jobs: res.job_cards, confirm },
      ]);
    } catch (err) {
      addNote(err instanceof Error ? err.message : "Unable to reach the AI assistant right now.");
    } finally {
      setSending(false);
    }
  }

  const title = hi ? "ApplySaathi सहायक" : "ApplySaathi Assistant";
  const quickPrompts = [
    ...(focusedField ? [hi ? "इस फ़ील्ड में क्या भरना है?" : "What should I enter in this field?"] : []),
    hi ? "कौन से दस्तावेज़ लगेंगे?" : "Which documents do I need?",
    hi ? "इस पेज पर मुझे दिक्कत हो रही है" : "I have a problem on this page",
  ];
  const greeting = hi
    ? "किसी भी पेज पर दिक्कत हो तो यहाँ पूछें। दस्तावेज़ अपलोड करने के लिए + दबाएँ।"
    : "Ask me if you get stuck on any page. Press + to upload documents.";

  if (open === null) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => toggle(true)}
        className="fixed right-4 bottom-20 z-50 inline-flex items-center gap-2 rounded-full bg-ok px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#0a7556] lg:bottom-6"
      >
        <MessageSquare className="h-4 w-4" />
        <span>{hi ? "AI से पूछें" : "Ask AI"}</span>
      </button>
    );
  }

  return (
    <aside
      aria-label={title}
      className="fixed right-3 bottom-20 z-50 flex h-[32rem] max-h-[calc(100dvh-6rem)] w-[22rem] max-w-[calc(100vw-1.5rem)] flex-col rounded-2xl border border-line bg-white shadow-xl lg:bottom-4 xl:sticky xl:top-0 xl:right-auto xl:bottom-auto xl:z-20 xl:h-[calc(100dvh-3px)] xl:max-h-none xl:shrink-0 xl:self-start xl:rounded-none xl:border-y-0 xl:border-r-0 xl:shadow-none"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">{title}</p>
          <p className="truncate text-xs text-muted">
            {focusedField
              ? `${hi ? "फ़ील्ड" : "Field"}: ${labels[focusedField] || focusedField}`
              : hi
                ? "हर पेज पर आपकी मदद"
                : "Help on every page"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => toggle(false)}
          aria-label="Close chat"
          className="grid h-8 w-8 place-items-center rounded-lg text-ink hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-3">
        {[{ role: "assistant", text: greeting } as Turn, ...turns].map((t, i) => (
          <div key={i} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap ${
                t.role === "user" ? "bg-ok text-white" : "border border-line bg-[#f8fafc] text-ink"
              }`}
            >
              {t.text}
              {t.jobs?.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="mt-1.5 block font-semibold text-ok underline"
                >
                  {job.title}
                </Link>
              ))}
              {t.confirm?.map((c) => (
                <button
                  key={`${c.field}-${c.value}`}
                  type="button"
                  onClick={() => void saveField(c.field, c.value)}
                  className="mt-1.5 block rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-left font-semibold text-amber-900"
                >
                  {hi ? "सेव करें" : "Save"} {labels[c.field] || c.field}: {c.value}
                </button>
              ))}
            </div>
          </div>
        ))}
        {sending && <p className="text-xs text-muted">{hi ? "सोच रहा हूँ..." : "Thinking..."}</p>}
      </div>

      <div className="flex flex-wrap gap-1.5 px-3 pb-2">
        {quickPrompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void send(p)}
            className="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ok hover:text-ok"
          >
            {p}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-center gap-2 border-t border-line p-2"
      >
        <DocumentUploadButton lang={lang} onMessage={addNote} />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={hi ? "अपना सवाल लिखें..." : "Type your question..."}
          className="h-10 min-w-0 flex-1 rounded-xl border border-line px-3 text-xs text-ink focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          aria-label="Send"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ok text-white hover:bg-[#0a7556] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
