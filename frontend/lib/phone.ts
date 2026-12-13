const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Devanagari/Bengali numerals to ASCII digits (preserved from prototype `norm()`). */
export function normalizeIndicDigits(input: string): string {
  return input
    .replace(/[०-९]/g, (ch) => String(DEVANAGARI_DIGITS.indexOf(ch)))
    .replace(/[০-৯]/g, (ch) => String(BENGALI_DIGITS.indexOf(ch)));
}

/** Normalize user-typed or pasted Indian mobile input into up to 10 ASCII digits. */
export function sanitizeMobileInput(raw: string): string {
  let digits = normalizeIndicDigits(raw).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

/** Match valid Indian 10-digit mobile numbers starting with 6–9 (from prototype `validate.py`). */
export function isValidIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

/** Format 10-digit Indian mobile into E.164 (`+91XXXXXXXXXX`) for Supabase Phone Auth. */
export function toE164India(raw: string): string | null {
  const digits = sanitizeMobileInput(raw);
  if (!isValidIndianMobile(digits)) return null;
  return `+91${digits}`;
}

/** Format `+91XXXXXXXXXX` or `XXXXXXXXXX` for readable display. */
export function formatIndianPhone(phone?: string | null): string {
  if (!phone) return "";
  const digits = sanitizeMobileInput(phone);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}
