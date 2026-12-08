import { createHash } from "node:crypto";

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Deterministic 8-char Crockford Base32 code derived from SHA-256(namespace:id). */
export function deriveShortCode(namespace: string, id: string): string {
  const digest = createHash("sha256").update(`${namespace}:${id}`).digest();
  let code = "";
  for (let i = 0; i < 8; i++) {
    const byte = digest[i] ?? 0;
    code += CROCKFORD_ALPHABET[byte % CROCKFORD_ALPHABET.length];
  }
  return code;
}

/** Unique human-readable account code prefixed by isolated panel/entity kind. */
export function accountCodeFor(input: {
  userId: string;
  role: string | null | undefined;
  partnerId?: string | null;
}): string {
  if (input.role === "admin") {
    return `ADM-${deriveShortCode("byte-acct", input.userId)}`;
  }
  if (input.partnerId) {
    return `PRT-${deriveShortCode("byte-partner", input.partnerId)}`;
  }
  if (input.role === "editor" || input.role === "staff" || input.role === "influencer") {
    return `EDT-${deriveShortCode("byte-acct", input.userId)}`;
  }
  return `USR-${deriveShortCode("byte-acct", input.userId)}`;
}

/** Deterministic unique membership pass code for active Club (LAB) and Pro subscribers. */
export function membershipCodeFor(input: {
  subscriptionId: string | null | undefined;
  accessLevel: "public" | "club" | "pro";
}): string | null {
  if (!input.subscriptionId) return null;
  if (input.accessLevel === "pro") {
    return `PRO-${deriveShortCode("byte-sub", input.subscriptionId)}`;
  }
  if (input.accessLevel === "club") {
    return `LAB-${deriveShortCode("byte-sub", input.subscriptionId)}`;
  }
  return null;
}

export type PanelKind = "admin" | "partner" | "editor" | "user";

/** Single canonical panel resolution ensuring Partner and Editor never mix. */
export function resolvePanelKind(input: {
  role: string | null | undefined;
  creatorEnabled?: boolean;
  hasPartner?: boolean;
}): PanelKind {
  if (input.role === "admin") return "admin";
  if (input.hasPartner) return "partner";
  if (
    input.role === "editor" ||
    input.role === "staff" ||
    input.role === "influencer" ||
    input.creatorEnabled
  ) {
    return "editor";
  }
  return "user";
}
