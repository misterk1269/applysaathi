"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { DOC_TYPE_LABELS, type Lang } from "@/lib/i18n";
import {
  DOC_TYPES,
  acceptFor,
  needsConsent,
  uploadDocument,
  type DocType,
} from "@/lib/upload-document";

/** Chat ke andar "+" button: document type chuno, file chuno, seedha upload. */
export function DocumentUploadButton({
  lang,
  onMessage,
}: {
  lang: Lang;
  onMessage: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typeRef = useRef<DocType>("marksheet");
  const labels = DOC_TYPE_LABELS[lang];

  useEffect(() => {
    if (!open) return;
    function close(e: Event) {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function pick(type: DocType) {
    typeRef.current = type;
    if (inputRef.current) {
      inputRef.current.accept = acceptFor(type);
      inputRef.current.click();
    }
    setOpen(false);
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const type = typeRef.current;
    setUploading(true);
    onMessage(`${lang === "hi" ? "अपलोड हो रहा है" : "Uploading"}: ${labels[type]} (${file.name})`);
    try {
      await uploadDocument(type, file, lang, consent);
      const ocrNote =
        type === "marksheet"
          ? lang === "hi"
            ? " जानकारी निकालने के लिए Documents पेज पर \"OCR चलाएँ\" दबाकर जाँचें।"
            : " Open the Documents page and press \"Run OCR\" to review the extracted details."
          : "";
      onMessage(
        `✅ ${labels[type]} ${lang === "hi" ? "अपलोड हो गया।" : "uploaded."}${ocrNote}`,
      );
    } catch (err) {
      onMessage(`❌ ${err instanceof Error ? err.message : "Upload failed."}`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={uploading}
        aria-expanded={open}
        aria-label={lang === "hi" ? "दस्तावेज़ अपलोड करें" : "Upload document"}
        title={lang === "hi" ? "दस्तावेज़ अपलोड करें" : "Upload document"}
        className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-white text-ink hover:border-ok hover:text-ok disabled:opacity-60"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-5 w-5" />}
      </button>

      {open && (
        <div className="absolute bottom-12 left-0 z-10 w-64 rounded-xl border border-line bg-white p-1.5 shadow-xl">
          {DOC_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              disabled={needsConsent(type) && !consent}
              onClick={() => pick(type)}
              className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-ink hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
            >
              {labels[type]}
            </button>
          ))}
          <label className="mt-1 flex cursor-pointer items-start gap-2 border-t border-line px-2.5 pt-2 pb-1 text-[11px] leading-snug text-muted">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-ok"
            />
            <span>
              {lang === "hi"
                ? "सहायक प्रमाणपत्र निजी रूप से सेव करने की अनुमति देता/देती हूँ।"
                : "I consent to storing supporting certificates privately."}
            </span>
          </label>
        </div>
      )}

      <input ref={inputRef} type="file" className="hidden" onChange={handleFile} />
    </div>
  );
}
