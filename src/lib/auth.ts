import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

/**
 * BYTE.ID — auth config (CHANGE 5 / C5-1).
 *
 * - Credentials (email + bcrypt password) is the primary provider.
 * - Decision C: the Google provider is registered ONLY when
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET exist in the environment,
 *   and the UI only shows the Google button when
 *   NEXT_PUBLIC_GOOGLE_ENABLED === "true" — honest UI, no dead buttons.
 * - Session is JWT (no server sessions table) carrying identity + session
 *   version. Sensitive APIs resolve the live role from the database.
 */

function googleProvider() {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return [];
  }
  return [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ];
}

/**
 * Google is an optional identity provider, while BYTE's authorization model
 * is rooted in the local User table. A verified Google address may create a
 * Google-only account or return to one, but it must never attach to an
 * existing password account: BYTE has no explicit account-linking flow.
 */
async function resolveGoogleUser(email: string, name: string | null, image: string | null) {
  const select = { id: true, role: true, creatorEnabled: true, isActive: true, sessionVersion: true, username: true, passwordHash: true } as const;
  const existing = await db.user.findUnique({ where: { email }, select });
  if (existing) {
    if (!existing.isActive || existing.passwordHash) return null;
    return existing;
  }

  try {
    return await db.user.create({
      data: { email, name, avatar: image, role: "user" },
      select,
    });
  } catch (error) {
    // A credentials signup can race the first Google sign-in. Re-read the
    // unique email row and fail closed if the winner is a password account.
    if ((error as { code?: string }).code !== "P2002") throw error;
    const raced = await db.user.findUnique({ where: { email }, select });
    return raced && raced.isActive && !raced.passwordHash ? raced : null;
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    CredentialsProvider({
      name: "BYTE.ID",
      credentials: {
        identifier: { label: "Email or username", type: "text" },
        // Compatibility for integrations that still submit the old key.
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const identifier = (credentials?.identifier ?? credentials?.email)?.trim().toLowerCase();
        const password = credentials?.password;
        if (!identifier || !password) return null;

        const forwarded = req.headers?.["x-forwarded-for"];
        const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim() || "unknown";
        const accountKey = createHash("sha256").update(identifier).digest("hex");
        if (
          !rateLimit(`login:ip:${ip}`, 30, 10 * 60_000) ||
          !rateLimit(`login:account:${accountKey}`, 10, 10 * 60_000)
        ) return null;

        const user = identifier.includes("@")
          ? await db.user.findUnique({ where: { email: identifier } })
          : await db.user.findUnique({ where: { username: identifier } });
        if (!user?.passwordHash) return null;
        // soft-disabled account (isActive=false) cannot sign in
        if (!user.isActive) return null;

        const ok = await compare(password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          username: user.username,
          role: user.role,
          creatorEnabled: user.creatorEnabled || user.role === "influencer",
          sessionVersion: user.sessionVersion,
        };
      },
    }),
    ...googleProvider(),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google") return true;
      const verifiedProfile = profile as { email_verified?: unknown } | undefined;
      const email = user.email?.trim().toLowerCase();
      if (!email || verifiedProfile?.email_verified !== true) return false;
      const local = await resolveGoogleUser(email, user.name ?? null, user.image ?? null);
      return Boolean(local?.isActive);
    },
    async jwt({ token, user, account, trigger, session }) {
      if (user) {
        if (account?.provider === "google") {
          const email = user.email?.trim().toLowerCase();
          const local = email
            ? await db.user.findUnique({
                where: { email },
              select: { id: true, role: true, creatorEnabled: true, isActive: true, sessionVersion: true, username: true, passwordHash: true },
              })
            : null;
          const validGoogleOnlyAccount = local?.isActive && !local.passwordHash;
          token.id = validGoogleOnlyAccount ? local.id : "";
          token.role = validGoogleOnlyAccount ? local.role : "user";
          token.creatorEnabled = validGoogleOnlyAccount ? (local.creatorEnabled || local.role === "influencer") : false;
          token.sver = validGoogleOnlyAccount ? local.sessionVersion : -1;
          token.username = validGoogleOnlyAccount ? local.username : null;
          token.usernameRequired = Boolean(validGoogleOnlyAccount && !local.username);
          token.identityProvider = "google";
        } else {
          token.id = user.id;
          token.role = user.role ?? "user";
          token.creatorEnabled = user.creatorEnabled === true || user.role === "influencer";
          token.sver = user.sessionVersion ?? 0;
          token.username = user.username ?? null;
          token.usernameRequired = false;
          token.identityProvider = "credentials";
        }
      }
      // Never adopt the current database version from an arbitrary session
      // update: that would revive cookies invalidated by a password reset.
      if (trigger === "update" && token.id) {
        const live = await db.user.findUnique({
          where: { id: token.id },
          select: { sessionVersion: true, username: true, creatorEnabled: true, role: true },
        });
        if (!live || live.sessionVersion !== (token.sver ?? 0)) {
          token.id = "";
          token.role = "user";
          token.creatorEnabled = false;
          token.sver = -1;
        } else {
          token.username = live.username;
          token.creatorEnabled = live.creatorEnabled || live.role === "influencer";
          if (token.identityProvider === "google") {
            token.usernameRequired = !live.username;
          }
        }
      }
      // C5-2: PATCH /api/me → client calls update({ name }) → the new name
      // lands in the JWT without a full re-sign-in.
      if (trigger === "update" && typeof session?.name === "string") {
        token.name = session.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? "";
        session.user.role = (token.role as string) ?? "user";
        session.user.creatorEnabled = token.creatorEnabled === true;
        session.user.sver = (token.sver as number) ?? 0;
        session.user.username = (token.username as string | null | undefined) ?? null;
        session.user.usernameRequired = token.usernameRequired === true;
      }
      return session;
    },
  },
};
