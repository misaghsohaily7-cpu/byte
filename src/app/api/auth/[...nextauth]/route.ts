import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * NextAuth v4 route-handler wiring for the App Router.
 * Handles: /api/auth/signin|signout|session|csrf|providers|callback|...
 */
const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
