/**
 * Pure cart math in Rial (BigInt, no floating point, no React).
 *
 * Product prices are EDITORIAL display strings ("۸۵۰٬۰۰۰ تومان"), so the
 * cart accepts only one unambiguous amount, normalizes to Rial, and does
 * every sum/× in BigInt. Unknown or ranged editorial prices stay unpriced.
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
 * Parse one unambiguous Iranian product amount into Rial (the smallest unit
 * accepted by the current catalog). Persian prices without a unit are
 * treated as Toman; English prices must state their currency. Ranges,
 * decimal prices, mixed currencies, and prose never become guessed totals.
 */
export function parsePriceRials(
  input: string | null | undefined,
  allowBareToman = false,
): bigint | null {
  if (!input) return null;
  const normalized = normalizeDigits(input).trim();
  const match = normalized.match(
    /^((?:[0-9]{1,3}(?:[,٬\s][0-9]{3})+)|(?:[0-9]+))\s*(تومان|تومن|ریال|toman|tomans|rial|riyal|rials|irr)?$/i,
  );
  if (!match || (!match[2] && !allowBareToman)) return null;
  const digits = match[1].replace(/[\s,٬]/g, "");
  if (!digits || digits.length > 18 || !digits.replace(/^0+/, "")) return null;

  const amount = BigInt(digits);
  const isRial = /^(ریال|rial|riyal|rials|irr)$/i.test(match[2] ?? "");
  return isRial ? amount : amount * BigInt(10);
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

/** Format exact Rial totals, using Toman when divisible by ten. */
export function formatIranianRials(value: bigint, isFa: boolean): string {
  const toman = value / BigInt(10);
  const remainder = value % BigInt(10);
  if (remainder === BigInt(0)) return formatToman(toman, isFa);

  const groupedRial = groupDigits(remainder.toString());
  const rial = isFa
    ? groupedRial.replace(/\d/g, (d) => FA_DIGITS[Number(d)])
    : groupedRial;
  return isFa
    ? `${formatToman(toman, true)} و ${rial} ریال`
    : `${formatToman(toman, false)} + ${rial} Rial`;
}
