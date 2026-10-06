/**
 * generate-invite-code.ts (I7) — PURE invite-code helpers. The alphabet
 * omits ambiguous glyphs (0/O, 1/I/l) so codes are easy to read aloud /
 * retype. Uniqueness against the DB is enforced by the repository (retry on
 * the (extremely rare) collision).
 */

export const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 8;

export function generateInviteCode(rand: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_CODE_ALPHABET[Math.floor(rand() * INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

/** Uppercase + trim (codes are case-insensitive). */
export function normalizeInviteCode(value: string): string {
  return (value ?? "").trim().toUpperCase();
}

/** Valid shape only (8 chars from the unambiguous alphabet). */
export function isValidInviteCode(value: string): boolean {
  const code = normalizeInviteCode(value);
  if (code.length !== INVITE_CODE_LENGTH) return false;
  for (const ch of code) if (!INVITE_CODE_ALPHABET.includes(ch)) return false;
  return true;
}
