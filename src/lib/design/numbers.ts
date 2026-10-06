/**
 * numbers.ts (D2) — numeral normalization, PURE.
 * Rule: EN/mono contexts use LATIN digits; FA prose uses Persian digits.
 * `toLatinDigits` defensively converts any Persian/Arabic-Indic numeral that
 * leaks into an EN/mono value (buttons, stat chips).
 */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toLatinDigits(input: string | number): string {
  return String(input)
    .replace(/[\u06F0-\u06F9]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[\u0660-\u0669]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

/** Persian digits for FA prose sentences (the inverse). */
export function toPersianDigits(input: string | number): string {
  return toLatinDigits(input).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}
