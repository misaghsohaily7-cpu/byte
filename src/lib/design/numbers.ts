/**
 * numbers.ts — numeral normalization, PURE.
 * Visible text follows the active site locale: Persian on fa, Latin on en.
 * `toLatinDigits` normalizes Persian and Arabic-Indic input when the English
 * locale is active; `toPersianDigits` does the inverse for Persian UI.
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

/**
 * Normalize digits in a piece of visible UI text for the active site locale.
 * This is intentionally separate from number formatting: punctuation,
 * labels, units, and surrounding copy stay exactly as authored.
 */
export function localizeDigits(input: string, lang: "fa" | "en"): string {
  return lang === "fa" ? toPersianDigits(input) : toLatinDigits(input);
}
