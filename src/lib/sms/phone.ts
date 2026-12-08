/**
 * Iranian mobile phone normalization & formatting helpers for SMS OTP auth.
 * Accepts Persian/Arabic digits, spaces, dashes, 09..., 9..., 989..., +989..., 00989...
 */

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toAsciiDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function normalizeIranMobile(raw: string): string | null {
  const cleaned = toAsciiDigits(raw).replace(/[\s\-()._]/g, "");
  let digits = cleaned;

  if (digits.startsWith("+")) {
    digits = digits.slice(1);
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  if (digits.startsWith("09") && digits.length === 11) {
    digits = `98${digits.slice(1)}`;
  } else if (digits.startsWith("9") && digits.length === 10) {
    digits = `98${digits}`;
  }

  if (!/^989\d{9}$/.test(digits)) {
    return null;
  }

  return `+${digits}`;
}

export function formatLocalIranPhone(e164: string): string {
  if (/^\+989\d{9}$/.test(e164)) {
    return `0${e164.slice(3)}`;
  }
  return e164;
}

export function maskIranPhone(e164: string): string {
  const local = formatLocalIranPhone(e164);
  if (local.length === 11) {
    return `${local.slice(0, 4)}***${local.slice(7)}`;
  }
  return e164;
}
