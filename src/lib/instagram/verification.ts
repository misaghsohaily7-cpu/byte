/**
 * verification.ts (I6) — PURE verification rules (level + badge + proof url).
 * Public display depends ONLY on the admin `isVerified` flag (Level 3); the
 * automated check never badges anyone.
 */
import { isValidHandle } from "@/lib/schemas/influencer";

export type VerificationLevel = 0 | 1 | 2 | 3;

export type VerificationSignals = {
  isVerified: boolean;
  handleCheckResult?: string | null;
  instagramHandle?: string | null;
};

/**
 * Level 3 admin-verified · Level 2 existence-checked ("found") · Level 1
 * format-valid · Level 0 otherwise.
 */
export function verificationLevel(u: VerificationSignals): VerificationLevel {
  if (u.isVerified) return 3;
  if (u.handleCheckResult === "found") return 2;
  return u.instagramHandle && isValidHandle(u.instagramHandle) ? 1 : 0;
}

/** The PUBLIC "Verified Creator" badge shows ONLY for admin verification. */
export function showVerifiedBadge(isVerified: boolean | null | undefined): boolean {
  return isVerified === true;
}

export const VERIFICATION_LEVEL_LABEL: Record<VerificationLevel, string> = {
  0: "Unverified",
  1: "Format valid",
  2: "Existence confirmed",
  3: "Admin verified",
};

/** A proof URL/path is a non-empty string (relative media URL or absolute). */
export function isValidProofUrl(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 500;
}
