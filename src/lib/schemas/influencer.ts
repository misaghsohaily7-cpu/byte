/**
 * influencer.ts (I1) — influencer-profile validation. PURE.
 *
 * FIELD-NAME NOTE (G2): the DB columns for bio/avatar already exist from the
 * C1 author profile (bioFa / bioEn / avatar); we REUSE them rather than adding
 * duplicate bio_fa / bio_en / profileImage columns. This schema therefore
 * speaks the same names the profile API already uses.
 *
 * The Instagram handle is stored LOWERCASE (superset of the required
 * case-insensitive uniqueness); the regex rejects '@', spaces and any char
 * outside [a-zA-Z0-9._], and caps length at 30.
 */
import { z } from "zod";

export const INSTAGRAM_HANDLE_RE = /^[a-zA-Z0-9._]{1,30}$/;

/** PURE predicate (client + server share the exact rule). */
export function isValidHandle(raw: string): boolean {
  return INSTAGRAM_HANDLE_RE.test(raw.trim());
}

/**
 * PURE input normalizer for the handle FIELD: strips a leading @, lowercases,
 * drops any char outside the handle alphabet and caps at 30 — so the field
 * can only ever contain a (possibly partial) valid handle.
 */
export function normalizeHandleInput(value: string): string {
  return value
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 30);
}

/** "" → null, otherwise trimmed + lowercased; invalid formats fail the refine. */
export const instagramHandleSchema = z
  .string()
  .transform((raw) => {
    const t = raw.trim();
    return t === "" ? null : t.toLowerCase();
  })
  .refine((h) => h === null || INSTAGRAM_HANDLE_RE.test(h), { message: "invalid_handle" });

export const influencerProfileSchema = z.object({
  instagramHandle: instagramHandleSchema.optional(),
  /** server-refreshed only; accepted here for the admin/seed path */
  instagramFollowers: z.number().int().min(0).nullable().optional(),
  bioFa: z.string().max(500).nullable().optional(),
  bioEn: z.string().max(500).nullable().optional(),
  avatar: z.string().max(500).nullable().optional(),
  /** a Vertical registry id — its existence is checked at the API layer (G10) */
  specialty: z.string().max(40).nullable().optional(),
  isVerified: z.boolean().optional(),
});

export type InfluencerProfileInput = z.infer<typeof influencerProfileSchema>;
