"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { DOC_TYPE_LABELS, FIELD_LABELS } from "@/lib/i18n";
import type { ApplicationItem, DocumentItem } from "@/lib/types";

const SECTIONS: Array<{ title: string; keys: string[] }> = [
  {
    title: "1. Personal Details",
    keys: ["full_name", "father_name", "mother_name", "dob", "gender", "category", "mobile_number", "email"],
  },
  { title: "2. Address", keys: ["address", "district", "pincode"] },
  { title: "3. Education", keys: ["qualification", "board", "passing_year", "percentage"] },
];

/** Bhare hue form ki print copy (A4). Browser ke Print se PDF bhi ban jaati hai. */
export default function ApplicationPrintPage() {
  const { id } = useParams<{ id: string }>();
  const [app, setApp] = useState<ApplicationItem | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ application: ApplicationItem }>(`/api/applications/${id}`),
      apiFetch<{ documents: DocumentItem[] }>("/api/documents"),
    ])
      .then(([a, d]) => {
        setApp(a.application);
        setDocs(d.documents || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the form."));
  }, [id]);

  if (error) return <p className="p-8 text-sm text-rose-700">{error}</p>;
  if (!app) return <p className="p-8 text-sm text-muted">Loading form...</p>;

  const data: Record<string, string> = app.application_data || {};
  const submitted = app.status === "submitted_demo";
  const photo = docs.find((d) => d.document_type === "photo");
  const signature = docs.find((d) => d.document_type === "signature");

  return (
    <div className="min-h-screen bg-[#e9ecf1] px-3 py-6 print:bg-white print:p-0">
      <style>{`@page { size: A4; margin: 10mm; } @media print { body { min-height: 0 !important; } body > div[aria-hidden] { display: none; } }`}</style>

      <div className="mx-auto mb-4 flex max-w-[800px] justify-between gap-3 print:hidden">
        <Link
          href="/applications"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-ok px-4 text-sm font-semibold text-white"
        >
          <Printer className="h-4 w-4" /> Print / Save PDF
        </button>
      </div>

      <article className="mx-auto max-w-[800px] border border-slate-400 bg-white p-6 text-black sm:p-8 print:border-0 print:p-0">
        <p className="border border-black px-2 py-1 text-center text-[11px] font-bold">
          DEMO APPLICATION COPY — NOT A GOVERNMENT DOCUMENT
        </p>

        <header className="mt-4 flex items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold uppercase">{app.jobs?.organization || "Organisation"}</h1>
            <p className="text-sm font-semibold">{app.jobs?.title}</p>
            <p className="mt-2 text-xs">
              Reference No: <strong>{data.demo_ack_no || "Not submitted yet"}</strong>
            </p>
            <p className="text-xs">
              Status: <strong>{submitted ? "Submitted (Demo)" : "DRAFT — not submitted"}</strong>
            </p>
            <p className="text-xs">Created: {new Date(app.created_at).toLocaleDateString("en-IN")}</p>
          </div>
          <div className="flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden border border-black text-center text-[11px]">
            {photo?.signed_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.signed_url} alt="Passport photograph" className="h-full w-full object-cover" />
            ) : (
              "Photo not uploaded"
            )}
          </div>
        </header>

        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-4 break-inside-avoid print:mt-2">
            <h2 className="border border-black bg-slate-100 px-2 py-1 text-sm font-bold">{section.title}</h2>
            <table className="w-full border-collapse text-sm">
              <tbody>
                {section.keys.map((key) => (
                  <tr key={key}>
                    <th className="w-2/5 border border-black px-2 py-1 text-left font-semibold print:py-0.5">
                      {FIELD_LABELS.en[key] || key}
                    </th>
                    <td className="border border-black px-2 py-1 break-words print:py-0.5">{data[key] || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}

        <section className="mt-4 break-inside-avoid print:mt-2">
          <h2 className="border border-black bg-slate-100 px-2 py-1 text-sm font-bold">4. Uploaded Documents</h2>
          <ul className="border border-t-0 border-black px-6 py-2 text-sm">
            {docs.length === 0 && <li>None</li>}
            {docs.map((d) => (
              <li key={d.id} className="list-disc">
                {DOC_TYPE_LABELS.en[d.document_type] || d.document_type}
              </li>
            ))}
          </ul>
        </section>

        <footer className="mt-8 flex break-inside-avoid print:mt-3 items-end justify-between gap-4 text-xs">
          <p className="max-w-sm">
            Declaration: I confirm that the details above are correct to the best of my knowledge.
          </p>
          <div className="w-44 text-center">
            <div className="flex h-16 items-end justify-center">
              {signature?.signed_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={signature.signed_url} alt="Signature" className="max-h-16 max-w-full object-contain" />
              )}
            </div>
            <p className="border-t border-black pt-1 font-semibold">Signature of Candidate</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
