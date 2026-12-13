"use client";

import { LANG_COOKIE, type Lang } from "@/lib/i18n";

export function LanguageToggle({
  lang,
  onChange,
}: {
  lang: Lang;
  onChange: (next: Lang) => void;
}) {
  function selectLang(next: Lang) {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
    onChange(next);
  }

  return (
    <div
      className="inline-flex rounded-full border border-line bg-white p-0.5"
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => selectLang("en")}
        className={`min-h-8 rounded-full px-3 text-xs font-semibold transition ${
          lang === "en" ? "bg-ink text-white" : "text-muted hover:text-ink"
        }`}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => selectLang("hi")}
        className={`min-h-8 rounded-full px-3 text-xs font-semibold transition ${
          lang === "hi" ? "bg-ink text-white" : "text-muted hover:text-ink"
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
