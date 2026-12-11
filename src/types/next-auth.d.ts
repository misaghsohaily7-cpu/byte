import type { DefaultSession } from "next-auth";

/**
 * BYTE.ID session shape (CHANGE 5 / C5-1):
 * every session carries the user id + role ("user" | "staff") so
 * client UI and staff-only APIs can scope on the session alone.
 */
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      creatorEnabled: boolean;
      username: string | null;
      /** Google sessions must choose a public handle before using account features. */
      usernameRequired: boolean;
      /** session version — bumped on password change/reset (R5a) */
      sver: number;
      /** Opaque, revocable server record for admin sessions. */
      adminSessionId: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    role?: string;
    creatorEnabled?: boolean;
    sessionVersion?: number;
    username?: string | null;
    adminSessionId?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    creatorEnabled?: boolean;
    sver?: number;
    username?: string | null;
    usernameRequired?: boolean;
    identityProvider?: "credentials" | "google" | "sms";
    adminSessionId?: string | null;
  }
}
