/**
 * P1 — pure cart math (BigInt cents-of-toman, no floating point, no React).
 *
 * Product prices are EDITORIAL display strings ("۸۵۰٬۰۰۰ تومان"), so the
 * cart parses the digits (never re-invents them) and does every sum/× in
 * BigInt — safe for any length. formatToman is the single formatter shared
 * with the shop surfaces so a number never looks different in two places.
 * No BigInt literals (target ES2017) — values arrive via BigInt(string).
 */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹"; // ۰۱۲۳۴۵۶۷۸۹
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"; // ٠١٢٣٤٥٦٧٨٩

/** Persian/Arabic-Indic digits → ASCII (other characters untouched). */
export function normalizeDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const fa = FA_DIGITS.indexOf(ch);
    if (fa >= 0) {
      out += String(fa);
      continue;
    }
    const ar = AR_DIGITS.indexOf(ch);
    out += ar >= 0 ? String(ar) : ch;
  }
  return out;
}

/**
 * Parse an editorial price string to an integer amount (as BigInt), or null
 * when it carries no positive number ("تماس بگیرید", "0", junk). Grouping
 * marks ( , . ٬ ­_ and spaces) are stripped; ANY embedded digit run counts.
 */
export function parsePriceDigits(input: string | null | undefined): bigint | null {
  if (!input) return null;
  const digits = normalizeDigits(input).replace(/\D/g, "");
  // positivity without BigInt literals: leading-zero strip, empty ⇒ 0/none
  if (!digits.replace(/^0+/, "")) return null;
  return BigInt(digits);
}

/** Quantity clamp — integers 1–99 (NaN/undefined → 1). */
export function clampQty(qty: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.min(99, Math.max(1, Math.round(qty)));
}

/** One line's total; an unparseable unit price contributes 0 (displayed as —). */
export function lineTotal(unitPrice: bigint | null, qty: number): bigint {
  if (unitPrice === null) return BigInt(0);
  return unitPrice * BigInt(clampQty(qty));
}

/** Cart subtotal — exact for any length, no float drift. */
export function totalFor(lines: Array<{ unitPrice: bigint | null; qty: number }>): bigint {
  return lines.reduce((sum, l) => sum + lineTotal(l.unitPrice, l.qty), BigInt(0));
}

/** "1237500" → "1,237,500" (ASCII input only; grouping from the right). */
export function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * THE toman formatter (shared with shop surfaces):
 *   formatToman(BigInt(1237500), false) → "1,237,500 Toman"
 *   formatToman(BigInt(1237500), true)  → "۱٬۲۳۷٬۵۰۰ تومان"
 * Persian output uses the Persian thousands mark (U+060C), matching the
 * editorial seed convention ("۸۵۰٬۰۰۰ تومان").
 */
export function formatToman(value: bigint, isFa: boolean): string {
  const grouped = groupDigits(value.toString());
  if (!isFa) return `${grouped} Toman`;
  const faDigits = grouped.replace(/\d/g, (d) => FA_DIGITS[Number(d)]).replace(/,/g, "٬"); // ٬
  return `${faDigits} تومان`;
}
