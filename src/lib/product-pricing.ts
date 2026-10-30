import { formatToman, groupDigits, normalizeDigits } from "@/lib/cart-math";

/**
 * Canonical BYTE storefront prices are integer Toman. Editorial/localized
 * strings are generated from this value and must never be used to settle an
 * order. Legacy prices are accepted only when the Persian label explicitly
 * says Toman and contains one whole, unambiguous amount.
 */
export function parseTomanPrice(input: string | null | undefined): bigint | null {
  if (!input) return null;
  const normalized = normalizeDigits(input).trim();
  const match = normalized.match(
    /^((?:[0-9]{1,3}(?:[,٬\s][0-9]{3})+)|(?:[0-9]+))\s*(?:تومان|تومن|toman|tomans)$/i,
  );
  if (!match) return null;
  const digits = match[1].replace(/[,٬\s]/g, "");
  if (!digits || digits.length > 15 || !digits.replace(/^0+/, "")) return null;
  return BigInt(digits);
}

/** Strict admin entry: integer Toman, optionally grouped, no unit/range/decimal. */
export function parseTomanAmountInput(input: string | null | undefined): bigint | null {
  if (input == null || input.trim() === "") return null;
  const normalized = normalizeDigits(input).trim();
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:[,٬\s][0-9]{3})+)$/.test(normalized)) return null;
  const digits = normalized.replace(/[,٬\s]/g, "");
  if (digits.length > 15 || !digits.replace(/^0+/, "")) return null;
  const amount = BigInt(digits);
  return amount > BigInt(0) ? amount : null;
}

export function formatProductPrice(amountToman: bigint | null | undefined, isFa: boolean): string | undefined {
  if (amountToman == null || amountToman <= BigInt(0)) return undefined;
  if (isFa) return formatToman(amountToman, true);
  return `${groupDigits((amountToman * BigInt(10)).toString())} IRR`;
}

export function productPriceRials(amountToman: bigint | null | undefined): bigint | null {
  if (amountToman == null || amountToman <= BigInt(0)) return null;
  return amountToman * BigInt(10);
}
