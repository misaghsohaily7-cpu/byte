import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { accountCodeFor } from "@/lib/account-identity";
import { db } from "@/lib/db";

const GOOGLE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  avatar: true,
  role: true,
  creatorEnabled: true,
  isActive: true,
  sessionVersion: true,
  username: true,
  passwordHash: true,
  emailVerifiedAt: true,
  googleLinkPendingExpires: true,
  googleLinkPendingVersion: true,
} as const;

export type GoogleAccountUser = {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  role: string;
  creatorEnabled: boolean;
  isActive: boolean;
  sessionVersion: number;
  username: string | null;
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
};

export async function startGoogleAccountLink(userId: string, password: string): Promise<"ok" | "invalid" | "unavailable"> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, emailVerifiedAt: true, passwordHash: true, isActive: true, sessionVersion: true },
  });
  if (!user || !user.isActive || !user.emailVerifiedAt || !user.passwordHash) return "unavailable";
  if (!(await bcrypt.compare(password, user.passwordHash))) return "invalid";

  const now = new Date();
  const result = await db.user.updateMany({
    where: {
      id: user.id,
      isActive: true,
      emailVerifiedAt: { not: null },
      passwordHash: user.passwordHash,
      sessionVersion: user.sessionVersion,
    },
    data: {
      googleLinkPendingExpires: new Date(now.getTime() + 5 * 60_000),
      googleLinkPendingVersion: user.sessionVersion,
    },
  });
  return result.count === 1 ? "ok" : "unavailable";
}

async function findGoogleIdentity(providerAccountId: string) {
  return db.userIdentity.findUnique({
    where: { provider_providerAccountId: { provider: "google", providerAccountId } },
    select: { user: { select: GOOGLE_USER_SELECT } },
  });
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

/** Resolve a verified Google identity. Password accounts link only after an
 * authenticated, password-reauthenticated 5-minute intent was created. */
export async function resolveGoogleSignIn(input: {
  providerAccountId: string;
  email: string;
  name: string | null;
  avatar: string | null;
}): Promise<GoogleAccountUser | null> {
  const providerAccountId = input.providerAccountId.trim();
  const email = input.email.trim().toLowerCase();
  if (!providerAccountId || !email || email.length > 254) return null;

  const identity = await findGoogleIdentity(providerAccountId);
  if (identity) {
    const ownerOfEmail = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (ownerOfEmail && ownerOfEmail.id !== identity.user.id) return null;
    return identity.user.isActive ? identity.user : null;
  }

  const local = await db.user.findUnique({ where: { email }, select: GOOGLE_USER_SELECT });
  if (local && (!local.isActive || !local.emailVerifiedAt)) return null;

  if (local?.passwordHash) {
    if (!local.googleLinkPendingExpires || local.googleLinkPendingExpires <= new Date()) return null;
    try {
      return await db.$transaction(async (tx) => {
        const claimed = await tx.user.updateMany({
          where: {
            id: local.id,
            email,
            isActive: true,
            emailVerifiedAt: { not: null },
            passwordHash: local.passwordHash,
            sessionVersion: local.sessionVersion,
            googleLinkPendingVersion: local.sessionVersion,
            googleLinkPendingExpires: { gt: new Date() },
          },
          data: { googleLinkPendingExpires: null, googleLinkPendingVersion: null },
        });
        if (claimed.count !== 1) throw new Error("google_link_intent_expired");
        await tx.userIdentity.create({ data: { userId: local.id, provider: "google", providerAccountId } });
        return local;
      });
    } catch (error) {
      if (!uniqueViolation(error)) return null;
      const raced = await findGoogleIdentity(providerAccountId);
      return raced?.user.id === local.id && raced.user.isActive ? raced.user : null;
    }
  }

  if (local) {
    try {
      await db.userIdentity.create({ data: { userId: local.id, provider: "google", providerAccountId } });
      return local;
    } catch (error) {
      if (!uniqueViolation(error)) return null;
      const raced = await findGoogleIdentity(providerAccountId);
      return raced?.user.id === local.id && raced.user.isActive ? raced.user : null;
    }
  }

  try {
    return await db.$transaction(async (tx) => {
      const id = randomUUID();
      const created = await tx.user.create({
        data: {
          id,
          email,
          name: input.name?.trim() || null,
          avatar: input.avatar,
          role: "user",
          accountCode: accountCodeFor({ userId: id, role: "user" }),
          emailVerifiedAt: new Date(),
        },
        select: GOOGLE_USER_SELECT,
      });
      await tx.userIdentity.create({ data: { userId: created.id, provider: "google", providerAccountId } });
      return created;
    });
  } catch (error) {
    if (!uniqueViolation(error)) return null;
    const racedIdentity = await findGoogleIdentity(providerAccountId);
    if (racedIdentity) return racedIdentity.user.isActive ? racedIdentity.user : null;
    const racedEmail = await db.user.findUnique({ where: { email }, select: GOOGLE_USER_SELECT });
    if (!racedEmail || !racedEmail.isActive || racedEmail.passwordHash || !racedEmail.emailVerifiedAt) return null;
    try {
      await db.userIdentity.create({ data: { userId: racedEmail.id, provider: "google", providerAccountId } });
      return racedEmail;
    } catch (linkError) {
      if (!uniqueViolation(linkError)) return null;
      const finalIdentity = await findGoogleIdentity(providerAccountId);
      return finalIdentity?.user.id === racedEmail.id && finalIdentity.user.isActive ? finalIdentity.user : null;
    }
  }
}

export async function getGoogleIdentityUser(providerAccountId: string): Promise<GoogleAccountUser | null> {
  const identity = await findGoogleIdentity(providerAccountId);
  return identity?.user.isActive ? identity.user : null;
}
