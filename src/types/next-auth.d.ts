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
      /** session version — bumped on password change/reset (R5a) */
      sver: number;
    } & DefaultSession["user"];
  }

  interface User {
    role?: string;
    sessionVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    sver?: number;
  }
}
