import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";

/**
 * BYTE.ID — auth config (CHANGE 5 / C5-1).
 *
 * - Credentials (email + bcrypt password) is the primary provider.
 * - Decision C: the Google provider is registered ONLY when
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET exist in the environment,
 *   and the UI only shows the Google button when
 *   NEXT_PUBLIC_GOOGLE_ENABLED === "true" — honest UI, no dead buttons.
 * - Session is JWT (no server sessions table) carrying id + role so
 *   staff-only APIs (C5-4 admin) can scope on the session alone.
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
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        const user = await db.user.findUnique({ where: { email } });
        if (!user?.passwordHash) return null;
        // soft-disabled account (isActive=false) cannot sign in
        if (!user.isActive) return null;

        const ok = await compare(password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
    ...googleProvider(),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "user";
        token.sver = user.sessionVersion ?? 0;
      }
      // R5a: after the CURRENT user changes their own password, update()
      // refreshes the live sessionVersion here — this session survives,
      // everyone else's (older sver) bounces off admin//me surfaces.
      if (trigger === "update" && token.id) {
        const live = await db.user.findUnique({
          where: { id: token.id },
          select: { sessionVersion: true },
        });
        if (live) token.sver = live.sessionVersion;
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
        session.user.sver = (token.sver as number) ?? 0;
      }
      return session;
    },
  },
};
