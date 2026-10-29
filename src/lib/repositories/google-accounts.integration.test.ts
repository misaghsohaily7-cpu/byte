import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getGoogleIdentityUser, resolveGoogleSignIn, startGoogleAccountLink } from "./google-accounts";

const EMAIL = "bw023-google-link@byte.test";
const GOOGLE_ONLY_EMAIL = "bw023-google-only@byte.test";
const EXPIRED_EMAIL = "bw023-google-expired@byte.test";
const CONFLICT_EMAIL = "bw023-google-conflict@byte.test";
const PASSWORD = "ByteGoogleLinkStrong123";
const GOOGLE_SUBJECT = "bw023-google-subject-001";
const GOOGLE_ONLY_SUBJECT = "bw023-google-subject-002";
let userId = "";

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [EMAIL, GOOGLE_ONLY_EMAIL, EXPIRED_EMAIL, CONFLICT_EMAIL] } } });
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const user = await db.user.create({ data: { email: EMAIL, username: "bw023_google_link", role: "user", isActive: true, emailVerifiedAt: new Date(), passwordHash } });
  userId = user.id;
  await db.user.create({ data: { email: CONFLICT_EMAIL, username: "bw023_google_conflict", role: "user", isActive: true, emailVerifiedAt: new Date(), passwordHash } });
  await db.user.create({ data: { email: EXPIRED_EMAIL, username: "bw023_google_expired", role: "user", isActive: true, emailVerifiedAt: new Date(), passwordHash, sessionVersion: 2, googleLinkPendingExpires: new Date(Date.now() - 1), googleLinkPendingVersion: 2 } });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [EMAIL, GOOGLE_ONLY_EMAIL, EXPIRED_EMAIL, CONFLICT_EMAIL] } } });
});

describe("explicit Google account linking on isolated PostgreSQL", () => {
  it("requires password reauthentication, matching verified email, and a one-use link intent", async () => {
    expect(await resolveGoogleSignIn({ providerAccountId: GOOGLE_SUBJECT, email: EMAIL, name: "Link Test", avatar: null })).toBeNull();
    expect(await startGoogleAccountLink(userId, "wrong-password")).toBe("invalid");
    expect(await startGoogleAccountLink(userId, PASSWORD)).toBe("ok");

    const linked = await resolveGoogleSignIn({ providerAccountId: GOOGLE_SUBJECT, email: EMAIL, name: "Link Test", avatar: null });
    expect(linked).toMatchObject({ id: userId, email: EMAIL, role: "user" });
    expect(await db.userIdentity.count({ where: { userId, provider: "google", providerAccountId: GOOGLE_SUBJECT } })).toBe(1);
    await expect(db.user.findUniqueOrThrow({ where: { id: userId }, select: { googleLinkPendingExpires: true, googleLinkPendingVersion: true } })).resolves.toEqual({ googleLinkPendingExpires: null, googleLinkPendingVersion: null });
    await expect(resolveGoogleSignIn({ providerAccountId: GOOGLE_SUBJECT, email: EMAIL, name: "Link Test", avatar: null })).resolves.toMatchObject({ id: userId });
    await expect(getGoogleIdentityUser(GOOGLE_SUBJECT)).resolves.toMatchObject({ id: userId });
    await expect(resolveGoogleSignIn({ providerAccountId: GOOGLE_SUBJECT, email: "new-provider-email@byte.test", name: "Link Test", avatar: null })).resolves.toMatchObject({ id: userId });
    expect(await resolveGoogleSignIn({ providerAccountId: GOOGLE_SUBJECT, email: CONFLICT_EMAIL, name: "Other", avatar: null })).toBeNull();
  });

  it("rejects expired intents and does not create identities for a wrong email", async () => {
    const expired = await db.user.findUniqueOrThrow({ where: { email: EXPIRED_EMAIL }, select: { id: true } });
    expect(await resolveGoogleSignIn({ providerAccountId: "bw023-expired-subject", email: EXPIRED_EMAIL, name: null, avatar: null })).toBeNull();
    expect(await db.userIdentity.count({ where: { userId: expired.id } })).toBe(0);
    await expect(startGoogleAccountLink(expired.id, PASSWORD)).resolves.toBe("ok");
    await db.user.update({ where: { id: expired.id }, data: { googleLinkPendingExpires: new Date(Date.now() - 1) } });
    expect(await resolveGoogleSignIn({ providerAccountId: "bw023-expired-subject", email: EXPIRED_EMAIL, name: null, avatar: null })).toBeNull();
    expect(await db.userIdentity.count({ where: { userId: expired.id } })).toBe(0);
  });

  it("creates a default account only for a verified Google identity and maps repeat sign-ins by provider id", async () => {
    const first = await resolveGoogleSignIn({ providerAccountId: GOOGLE_ONLY_SUBJECT, email: GOOGLE_ONLY_EMAIL, name: "Google Only", avatar: null });
    expect(first).toMatchObject({ email: GOOGLE_ONLY_EMAIL, role: "user", passwordHash: null, emailVerifiedAt: expect.any(Date) });
    await expect(resolveGoogleSignIn({ providerAccountId: GOOGLE_ONLY_SUBJECT, email: GOOGLE_ONLY_EMAIL, name: "Google Only", avatar: null })).resolves.toMatchObject({ id: first?.id });
    expect(await db.userIdentity.count({ where: { provider: "google", providerAccountId: GOOGLE_ONLY_SUBJECT } })).toBe(1);
  });
});
