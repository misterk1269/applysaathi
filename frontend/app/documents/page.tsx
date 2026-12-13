"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileScan,
  Lock,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonCard } from "@/components/SkeletonCard";
import { StatusBadge } from "@/components/StatusBadge";
import { useAppContext } from "@/hooks/useAppContext";
import { apiFetch } from "@/lib/api";
import { DOC_TYPE_LABELS, FIELD_LABELS } from "@/lib/i18n";
import { fitImageToKbRange } from "@/lib/image-fit";
import type { DocumentItem, OcrResult } from "@/lib/types";

const DOC_TYPES = [
  "marksheet",
  "photo",
  "signature",
  "caste_certificate",
  "domicile_certificate",
  "other",
] as const;

export default function DocumentsPage() {
  const { lang, setLang, profile, refreshProfile } = useAppContext();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selectedType, setSelectedType] =
    useState<(typeof DOC_TYPES)[number]>("marksheet");
  const [supportingConsent, setSupportingConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [runningOcrId, setRunningOcrId] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [ocrDraftValues, setOcrDraftValues] = useState<Record<string, string>>({});
  const [ocrSelected, setOcrSelected] = useState<Record<string, boolean>>({});
  const [savingOcr, setSavingOcr] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await apiFetch<{ documents: DocumentItem[] }>("/api/documents");
      setDocs(res.documents || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load documents.",
      );
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const needsSupportingConsent =
    selectedType === "caste_certificate" ||
    selectedType === "domicile_certificate" ||
    selectedType === "other";

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setErrorMsg(null);
    setStatusMsg(null);

    if (needsSupportingConsent && !supportingConsent) {
      setErrorMsg(
        lang === "hi"
          ? "सहायक प्रमाणपत्र अपलोड करने से पहले कृपया सहमति चेकबॉक्स चुनें।"
          : "Please confirm explicit consent before uploading supporting certificates.",
      );
      return;
    }

    let uploadFile = rawFile;
    if (selectedType === "photo") {
      const resized = await fitImageToKbRange(rawFile, 20, 50);
      if (!resized) {
        setErrorMsg(
          lang === "hi"
            ? "पासपोर्ट फोटो 20–50 KB में नहीं बदल सका। कृपया साफ़ फोटो चुनें।"
            : "Could not compress passport photo into 20–50 KB. Try a clearer image.",
        );
        return;
      }
      uploadFile = resized;
    } else if (selectedType === "signature") {
      const resized = await fitImageToKbRange(rawFile, 10, 20);
      if (!resized) {
        setErrorMsg(
          lang === "hi"
            ? "हस्ताक्षर 10–20 KB में नहीं बदल सका। कृपया साफ़ फोटो चुनें।"
            : "Could not compress signature into 10–20 KB. Try a clearer image.",
        );
        return;
      }
      uploadFile = resized;
    }

    const formData = new FormData();
    formData.append("document_type", selectedType);
    formData.append("consent_confirmed", String(!needsSupportingConsent || supportingConsent));
    formData.append("file", uploadFile);

    setUploading(true);
    try {
      const res = await apiFetch<{ document: DocumentItem }>("/api/documents/upload", {
        method: "POST",
        body: formData,
      });
      setStatusMsg(
        lang === "hi"
          ? "दस्तावेज़ प्राइवेट स्टोरेज में सुरक्षित रूप से अपलोड हो गया।"
          : "Document uploaded to private storage.",
      );
      await loadDocuments();
      if (selectedType === "marksheet" && res.document?.id) {
        await handleRunOcr(res.document.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleRunOcr(docId: string) {
    setRunningOcrId(docId);
    setErrorMsg(null);
    setOcrResult(null);
    try {
      const res = await apiFetch<OcrResult>(`/api/documents/${docId}/ocr`, {
        method: "POST",
      });
      setOcrResult(res);
      const values: Record<string, string> = {};
      const checks: Record<string, boolean> = {};
      for (const item of res.fields) {
        if (item.value) {
          values[item.field] = item.value;
          // Auto-select ONLY green verified fields; yellow conflicts/uncertain require explicit user check
          checks[item.field] = item.status === "green";
        }
      }
      setOcrDraftValues(values);
      setOcrSelected(checks);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "OCR extraction failed.");
    } finally {
      setRunningOcrId(null);
    }
  }

  async function handleConfirmOcrSave() {
    const approved: Record<string, string> = {};
    for (const [key, isChecked] of Object.entries(ocrSelected)) {
      if (isChecked && ocrDraftValues[key]) {
        approved[key] = ocrDraftValues[key];
      }
    }
    if (Object.keys(approved).length === 0) {
      setErrorMsg(
        lang === "hi"
          ? "सेव करने के लिए कम से कम एक फ़ील्ड चुनें।"
          : "Select at least one extracted field to save.",
      );
      return;
    }

    setSavingOcr(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/documents/confirm-ocr", {
        method: "POST",
        body: JSON.stringify({ approved_fields: approved }),
      });
      setStatusMsg(
        lang === "hi"
          ? "चयनित OCR विवरण आपकी प्रोफ़ाइल में सत्यापित होकर सेव हो गए।"
          : "Confirmed OCR values saved to your profile.",
      );
      setOcrResult(null);
      await refreshProfile();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save confirmed OCR values.",
      );
    } finally {
      setSavingOcr(false);
    }
  }

  async function handleDelete(docId: string) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/documents/${docId}`, { method: "DELETE" });
      await loadDocuments();
      if (ocrResult?.document_id === docId) {
        setOcrResult(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  const docLabels = DOC_TYPE_LABELS[lang];
  const fieldLabels = FIELD_LABELS[lang];

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      userName={profile?.full_name}
      userPhone={profile?.mobile_number}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            {lang === "hi" ? "मेरे दस्तावेज़ और OCR" : "My Documents & OCR"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {lang === "hi"
              ? "सभी फ़ाइलें निजी Supabase स्टोरेज (User_document) में सुरक्षित रहती हैं।"
              : "Files are stored privately in User_document and accessed only with short-lived signed URLs."}
          </p>
        </div>

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900">
            {errorMsg}
          </div>
        )}

        {/* Upload Card */}
        <section className="rounded-2xl border border-line bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ok">
            <Lock className="h-3.5 w-3.5" aria-hidden />
            <span>
              {lang === "hi"
                ? "PDF / JPG / PNG (अधिकतम 5 MB)"
                : "PDF, JPG, or PNG (Max 5 MB)"}
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-1.5">
              <label
                htmlFor="docType"
                className="text-xs font-bold text-ink"
              >
                {lang === "hi" ? "दस्तावेज़ चुनें" : "Document type"}
              </label>
              <select
                id="docType"
                value={selectedType}
                onChange={(e) =>
                  setSelectedType(e.target.value as (typeof DOC_TYPES)[number])
                }
                className="h-11 rounded-xl border border-line bg-white px-3.5 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {docLabels[dt]}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-ok px-5 text-sm font-semibold text-white transition hover:bg-[#0a7556]">
              <Upload className="h-4 w-4" aria-hidden />
              <span>
                {uploading
                  ? lang === "hi"
                    ? "अपलोड हो रहा है..."
                    : "Uploading..."
                  : lang === "hi"
                    ? "फ़ाइल चुनें और अपलोड करें"
                    : "Choose File & Upload"}
              </span>
              <input
                type="file"
                className="hidden"
                disabled={uploading}
                accept={
                  selectedType === "photo" || selectedType === "signature"
                    ? "image/jpeg,image/png"
                    : "image/jpeg,image/png,application/pdf"
                }
                onChange={handleFileSelect}
              />
            </label>
          </div>

          {needsSupportingConsent && (
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <input
                type="checkbox"
                checked={supportingConsent}
                onChange={(e) => setSupportingConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-ok"
              />
              <span>
                {lang === "hi"
                  ? "मैं पुष्टि करता/करती हूँ कि यह प्रमाणपत्र मेरे द्वारा चुनी गई परीक्षा के लिए आवश्यक है और मैं इसे सुरक्षित रूप से सेव करने की अनुमति देता/देती हूँ। (Aadhaar तभी अपलोड करें जब आवश्यक हो)"
                  : "I confirm this supporting certificate is required for my chosen application and consent to storing it privately."}
              </span>
            </label>
          )}
        </section>

        {/* OCR Review Table */}
        {ocrResult && (
          <section className="rounded-2xl border-2 border-ok/30 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-ink">
                  {lang === "hi"
                    ? "दस्तावेज़ से निकाली गई जानकारी की समीक्षा"
                    : "Review Extracted Document Fields"}
                </h2>
                <p className="mt-1 text-xs text-muted">{ocrResult.message}</p>
              </div>
              <div className="flex gap-2">
                <StatusBadge variant="green" label={lang === "hi" ? "हरा = सत्यापित" : "Green = Verified"} />
                <StatusBadge variant="yellow" label={lang === "hi" ? "पीला = पुष्टि करें" : "Yellow = Confirm"} />
                <StatusBadge variant="red" label={lang === "hi" ? "लाल = अनुपस्थित" : "Red = Missing"} />
              </div>
            </div>

            <div className="mt-4 divide-y divide-line rounded-xl border border-line">
              {ocrResult.fields.map((item) => (
                <div
                  key={item.field}
                  className="grid gap-3 p-3.5 sm:grid-cols-[200px_1fr_auto] sm:items-center"
                >
                  <div>
                    <p className="text-sm font-bold text-ink">
                      {fieldLabels[item.field] || item.field}
                    </p>
                    {item.reason && (
                      <p className="text-xs text-muted">{item.reason}</p>
                    )}
                  </div>

                  <div>
                    {item.status === "red" ? (
                      <span className="text-xs text-rose-700">
                        {lang === "hi" ? "दस्तावेज़ में नहीं मिला" : "Not detected"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        value={ocrDraftValues[item.field] ?? ""}
                        onChange={(e) =>
                          setOcrDraftValues((prev) => ({
                            ...prev,
                            [item.field]: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-lg border border-line px-3 text-sm text-ink"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge
                      variant={item.status}
                      label={
                        item.status === "green"
                          ? lang === "hi"
                            ? "सत्यापित"
                            : "Verified"
                          : item.status === "yellow"
                            ? lang === "hi"
                              ? "पुष्टि करें"
                              : "Confirm"
                            : lang === "hi"
                              ? "अनुपस्थित"
                              : "Missing"
                      }
                    />
                    {item.status !== "red" && (
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(ocrSelected[item.field])}
                          onChange={(e) =>
                            setOcrSelected((prev) => ({
                              ...prev,
                              [item.field]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-ok"
                        />
                        <span>{lang === "hi" ? "सेव करें" : "Save"}</span>
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setOcrResult(null)}
                className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-muted hover:text-ink"
              >
                {lang === "hi" ? "बंद करें" : "Dismiss"}
              </button>
              <button
                type="button"
                disabled={savingOcr}
                onClick={handleConfirmOcrSave}
                className="min-h-11 rounded-xl bg-ok px-5 text-sm font-semibold text-white hover:bg-[#0a7556] disabled:opacity-50"
              >
                {savingOcr
                  ? lang === "hi"
                    ? "सेव हो रहा है..."
                    : "Saving..."
                  : lang === "hi"
                    ? "पुष्टि किए गए फ़ील्ड सेव करें"
                    : "Save Confirmed Fields to Profile"}
              </button>
            </div>
          </section>
        )}

        {/* Uploaded Documents List */}
        {loadingDocs ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : docs.length === 0 ? (
          <EmptyState
            icon={Upload}
            title={
              lang === "hi"
                ? "अभी कोई दस्तावेज़ अपलोड नहीं है"
                : "No documents uploaded yet"
            }
            description={
              lang === "hi"
                ? "ऊपर से अपनी 10वीं/12वीं की मार्कशीट, पासपोर्ट फोटो और हस्ताक्षर अपलोड करें।"
                : "Upload your marksheet to extract details via OCR, along with your passport photo and signature."
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((doc) => {
              const isPdf = doc.file_path.toLowerCase().endsWith(".pdf");
              return (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink">
                        {docLabels[doc.document_type] || doc.document_type}
                      </h3>
                      <StatusBadge
                        variant="green"
                        label={lang === "hi" ? "सुरक्षित" : "Private"}
                      />
                    </div>

                    <div className="mt-3 flex h-36 items-center justify-center overflow-hidden rounded-xl border border-line bg-[#f8fafc]">
                      {doc.signed_url && !isPdf ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={doc.signed_url}
                          alt={doc.document_type}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs font-semibold text-muted">
                          {isPdf ? "PDF Document (Private)" : "Preview unavailable"}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      {new Date(doc.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {doc.signed_url && (
                      <a
                        href={doc.signed_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-semibold text-ink hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{lang === "hi" ? "देखें" : "View"}</span>
                      </a>
                    )}
                    {(doc.document_type === "marksheet" ||
                      doc.document_type === "caste_certificate" ||
                      doc.document_type === "domicile_certificate") && (
                      <button
                        type="button"
                        disabled={runningOcrId === doc.id}
                        onClick={() => handleRunOcr(doc.id)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-semibold text-white hover:bg-ink-2 disabled:opacity-50"
                      >
                        <FileScan className="h-3.5 w-3.5" />
                        <span>
                          {runningOcrId === doc.id
                            ? lang === "hi"
                              ? "पढ़ रहा है..."
                              : "Reading..."
                            : lang === "hi"
                              ? "OCR चलाएँ"
                              : "Run OCR"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "हटाएँ" : "Delete"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
