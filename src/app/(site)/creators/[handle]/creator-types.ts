/**
 * creator-types.ts (I3) — the serializable shape the public creator page
 * passes from the server component down to the client screen. Mirrors the
 * repository's PublicCreator 1:1.
 */
export type CreatorPublic = {
  id: string;
  name: string | null;
  username: string | null;
  instagramHandle: string;
  instagramFollowers: number | null;
  bioFa: string | null;
  bioEn: string | null;
  avatar: string | null;
  specialty: string | null;
  isVerified: boolean;
  /** I8 — activity tier ("bronze" | "silver" | "gold" | "platinum") */
  activityTier: string;
};
