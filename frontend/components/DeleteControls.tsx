"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { clearAssistantHistory } from "@/components/AssistantDock";
import { apiFetch } from "@/lib/api";
import type { Lang } from "@/lib/i18n";
import { createClient } from "@/utils/supabase/client";

type Action = "data" | "account";

/** Settings ka "Delete data / Delete account". DELETE type kiye bina kuch nahi mitta. */
export function DeleteControls({ lang }: { lang: Lang }) {
  const [action, setAction] = useState<Action | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hi = lang === "hi";

  const options: Array<{ id: Action; title: string; detail: string }> = [
    {
      id: "data",
      title: hi ? "मेरा डेटा हटाएँ" : "Delete my data",
      detail: hi
        ? "प्रोफ़ाइल की जानकारी, दस्तावेज़ और आवेदन हट जाएँगे। अकाउंट और मोबाइल नंबर रहेंगे।"
        : "Removes profile details, documents and applications. Your account and mobile number stay.",
    },
    {
      id: "account",
      title: hi ? "अकाउंट हटाएँ" : "Delete account",
      detail: hi
        ? "अकाउंट और उसका सारा डेटा हमेशा के लिए हट जाएगा।"
        : "Permanently removes your account and all of its data.",
    },
  ];

  async function run() {
    if (!action || typed !== "DELETE") return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(action === "data" ? "/api/account/delete-data" : "/api/account/delete", {
        method: "POST",
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      clearAssistantHistory();
      localStorage.removeItem("as_autofill_payload");
      if (action === "account") {
        await createClient().auth.signOut({ scope: "local" });
        window.location.href = "/";
      } else {
        window.location.href = "/dashboard";
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deletion failed.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {options.map((o) => (
        <div key={o.id} className="rounded-xl border border-rose-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-xs text-muted">{o.detail}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAction(o.id);
                setTyped("");
                setError(null);
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {o.title}
            </button>
          </div>

          {action === o.id && (
            <div className="mt-3 space-y-2 border-t border-rose-200 pt-3">
              <label className="grid gap-1 text-xs font-bold text-rose-800">
                {hi
                  ? "यह वापस नहीं होगा। पक्का करने के लिए DELETE लिखें:"
                  : "This cannot be undone. Type DELETE to confirm:"}
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className="h-10 rounded-lg border border-line px-3 text-sm font-normal text-ink"
                />
              </label>
              {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={typed !== "DELETE" || busy}
                  onClick={() => void run()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {o.title}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAction(null)}
                  className="min-h-10 rounded-xl border border-line px-4 text-sm font-semibold text-ink"
                >
                  {hi ? "रद्द करें" : "Cancel"}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
