import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";
import { createAdminSessionId } from "@/lib/repositories/admin-security";
import { getGoogleIdentityUser, resolveGoogleSignIn } from "@/lib/repositories/google-accounts";
import { resolveSmsSignIn } from "@/lib/repositories/sms-accounts";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { verifySmsOtpChallenge } from "@/lib/sms/otp";
import { normalizeIranMobile } from "@/lib/sms/phone";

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

        const headers = new Headers();
        const forwarded = req.headers?.["x-forwarded-for"];
        const forwardedValue = Array.isArray(forwarded) ? forwarded.join(",") : forwarded;
        if (forwardedValue) headers.set("x-forwarded-for", forwardedValue);
        const ip = trustedClientIp(headers);
        const accountKey = createHash("sha256").update(identifier).digest("hex");
        if (
          (ip !== null && !(await rateLimitAsync(`login:ip:${ip}`, 30, 10 * 60_000))) ||
          !(await rateLimitAsync(`login:account:${accountKey}`, 10, 10 * 60_000))
        ) return null;

        const user = identifier.includes("@")
          ? await db.user.findUnique({ where: { email: identifier } })
          : await db.user.findUnique({ where: { username: identifier } });
        if (!user?.passwordHash) return null;
        // soft-disabled account (isActive=false) cannot sign in
        if (!user.isActive) return null;

        const ok = await compare(password, user.passwordHash);
        if (!ok || !user.emailVerifiedAt) return null;

        let adminSessionId: string | undefined;
        if (user.role === "admin") {
          const forwardedAgent = req.headers?.["user-agent"];
          const userAgent = Array.isArray(forwardedAgent) ? forwardedAgent.join(" ") : forwardedAgent;
          const row = await db.adminSession.create({
            data: {
              id: createAdminSessionId(),
              userId: user.id,
              userAgent: userAgent?.slice(0, 256) ?? null,
              expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60_000),
            },
            select: { id: true },
          });
          adminSessionId = row.id;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          username: user.username,
          role: user.role,
          creatorEnabled: user.creatorEnabled || user.role === "influencer",
          sessionVersion: user.sessionVersion,
          adminSessionId,
        };
      },
    }),
    CredentialsProvider({
      id: "sms-otp",
      name: "BYTE.SMS",
      credentials: {
        phone: { label: "Mobile phone", type: "text" },
        code: { label: "OTP code", type: "text" },
        challengeToken: { label: "Challenge token", type: "text" },
        name: { label: "Name", type: "text" },
        ref: { label: "Referral", type: "text" },
      },
      async authorize(credentials, req) {
        const config = await getSmsAuthConfig();
        if (!config.enabled) return null;

        const phone = normalizeIranMobile(credentials?.phone ?? "");
        const code = credentials?.code ?? "";
        const challengeToken = credentials?.challengeToken ?? "";
        if (!phone || !code || !challengeToken) return null;

        const headers = new Headers();
        const forwarded = req?.headers?.["x-forwarded-for"];
        const forwardedValue = Array.isArray(forwarded) ? forwarded.join(",") : forwarded;
        if (forwardedValue) headers.set("x-forwarded-for", forwardedValue);
        const ip = trustedClientIp(headers);
        if (
          (ip !== null && !(await rateLimitAsync(`sms-login:ip:${ip}`, 30, 10 * 60_000))) ||
          !(await rateLimitAsync(`sms-login:phone:${phone}`, 10, 10 * 60_000))
        ) {
          return null;
        }

        const verified = await verifySmsOtpChallenge({ phone, code, challengeToken });
        if (!verified.ok) return null;

        const local = await resolveSmsSignIn({
          phone: verified.phone,
          name: credentials?.name ?? null,
          ref: credentials?.ref ?? null,
        });
        if (!local || !local.isActive || local.role === "admin") return null;

        return {
          id: local.id,
          email: local.email,
          name: local.name,
          username: local.username,
          role: local.role,
          creatorEnabled: local.creatorEnabled || local.role === "influencer",
          sessionVersion: local.sessionVersion,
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
      const providerAccountId = account.providerAccountId;
      if (!email || !providerAccountId || verifiedProfile?.email_verified !== true) return false;
      const local = await resolveGoogleSignIn({ providerAccountId, email, name: user.name ?? null, avatar: user.image ?? null });
      return Boolean(local?.isActive);
    },
    async jwt({ token, user, account, trigger, session }) {
      if (user) {
        if (account?.provider === "google") {
          const local = account.providerAccountId ? await getGoogleIdentityUser(account.providerAccountId) : null;
          const validGoogleIdentity = local?.isActive && local.emailVerifiedAt;
          token.id = validGoogleIdentity ? local.id : "";
          token.role = validGoogleIdentity ? local.role : "user";
          token.creatorEnabled = validGoogleIdentity ? (local.creatorEnabled || local.role === "influencer") : false;
          token.sver = validGoogleIdentity ? local.sessionVersion : -1;
          token.username = validGoogleIdentity ? local.username : null;
          token.usernameRequired = Boolean(validGoogleIdentity && !local.username);
          token.identityProvider = "google";
          token.adminSessionId = null;
          if (validGoogleIdentity && local.role === "admin") {
            const row = await db.adminSession.create({
              data: {
                id: createAdminSessionId(),
                userId: local.id,
                expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60_000),
              },
              select: { id: true },
            });
            token.adminSessionId = row.id;
          }
        } else if (account?.provider === "sms-otp") {
          token.id = user.id;
          token.role = user.role ?? "user";
          token.creatorEnabled = user.creatorEnabled === true || user.role === "influencer";
          token.sver = user.sessionVersion ?? 0;
          token.username = user.username ?? null;
          token.usernameRequired = false;
          token.identityProvider = "sms";
          token.adminSessionId = null;
        } else {
          token.id = user.id;
          token.role = user.role ?? "user";
          token.creatorEnabled = user.creatorEnabled === true || user.role === "influencer";
          token.sver = user.sessionVersion ?? 0;
          token.username = user.username ?? null;
          token.usernameRequired = false;
          token.identityProvider = "credentials";
          token.adminSessionId = (user.adminSessionId as string | undefined) ?? null;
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
        session.user.adminSessionId = (token.adminSessionId as string | null | undefined) ?? null;
      }
      return session;
    },
  },
};
