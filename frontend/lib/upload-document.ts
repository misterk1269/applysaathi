import { apiFetch } from "@/lib/api";
import type { Lang } from "@/lib/i18n";
import { fitImageToKbRange } from "@/lib/image-fit";
import type { DocumentItem } from "@/lib/types";

export const DOC_TYPES = [
  "marksheet",
  "photo",
  "signature",
  "caste_certificate",
  "domicile_certificate",
  "other",
] as const;

export type DocType = (typeof DOC_TYPES)[number];

/** Upload ke baad yeh event fire hota hai taaki khule hue pages apni document list refresh karein. */
export const DOCUMENTS_CHANGED_EVENT = "applysaathi:documents-changed";

export function needsConsent(type: DocType) {
  return type === "caste_certificate" || type === "domicile_certificate" || type === "other";
}

export function acceptFor(type: DocType) {
  return type === "photo" || type === "signature"
    ? "image/jpeg,image/png"
    : "image/jpeg,image/png,application/pdf";
}

/** Photo/signature ko portal size mein resize karke private storage mein upload karta hai. */
export async function uploadDocument(
  type: DocType,
  rawFile: File,
  lang: Lang,
  consentGiven = false,
): Promise<DocumentItem> {
  if (needsConsent(type) && !consentGiven) {
    throw new Error(
      lang === "hi"
        ? "सहायक प्रमाणपत्र अपलोड करने से पहले कृपया सहमति चेकबॉक्स चुनें।"
        : "Please confirm explicit consent before uploading supporting certificates.",
    );
  }

  let file = rawFile;
  if (type === "photo") {
    const resized = await fitImageToKbRange(rawFile, 20, 50);
    if (!resized) {
      throw new Error(
        lang === "hi"
          ? "पासपोर्ट फोटो 20–50 KB में नहीं बदल सका। कृपया साफ़ फोटो चुनें।"
          : "Could not compress passport photo into 20–50 KB. Try a clearer image.",
      );
    }
    file = resized;
  } else if (type === "signature") {
    const resized = await fitImageToKbRange(rawFile, 10, 20);
    if (!resized) {
      throw new Error(
        lang === "hi"
          ? "हस्ताक्षर 10–20 KB में नहीं बदल सका। कृपया साफ़ फोटो चुनें।"
          : "Could not compress signature into 10–20 KB. Try a clearer image.",
      );
    }
    file = resized;
  }

  const body = new FormData();
  body.append("document_type", type);
  body.append("consent_confirmed", String(!needsConsent(type) || consentGiven));
  body.append("file", file);

  const res = await apiFetch<{ document: DocumentItem }>("/api/documents/upload", {
    method: "POST",
    body,
  });
  window.dispatchEvent(new CustomEvent(DOCUMENTS_CHANGED_EVENT));
  return res.document;
}
