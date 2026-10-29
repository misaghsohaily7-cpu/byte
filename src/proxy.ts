import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { isPreviewPath } from "@/lib/editor/preview-access";
import { creatorOnlyRedirect } from "@/lib/influencer-access";
import { isCrossOriginMutation } from "@/lib/request-security";

/**
 * BYTE — REQUEST-ID PROXY (MEGA P5; the Next 16 successor of the deprecated
 * middleware convention — src/proxy.ts exports `proxy`). Attaches an
 * `x-request-id` to every non-asset request: generated per request
 * (crypto.randomUUID) or propagated from an upstream proxy that already set
 * one. The id is echoed on the RESPONSE header (curl -D - proves it) AND
 * injected into the request headers so server components / route handlers
 * can read it via headers() and pass it to src/lib/logger.ts for structured
 * lines.
 *
 * Dependency-free, edge-safe: no Node APIs beyond the Web-standard
 * crypto.randomUUID (available in the proxy runtime + Node ≥ 19).
 */

const INCOMING_MAX_LEN = 128;

/** Trust the upstream value only if it looks like an opaque token. */
function sanitize(incoming: string | null): string | null {
  if (!incoming) return null;
  const trimmed = incoming.trim();
  if (!trimmed || trimmed.length > INCOMING_MAX_LEN) return null;
  /* header values cannot inject CRLF via the Headers API, but keep ids clean */
  return /^[\w.-]+$/.test(trimmed) ? trimmed : null;
}

function newId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  /* deterministic-shaped fallback (old runtimes) — still unique enough */
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

function applySecurityHeaders(response: NextResponse, request: NextRequest): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // Do not let a caller manufacture HSTS by spoofing X-Forwarded-Proto. A
  // TLS-terminating edge should add HSTS itself when its origin is HTTP.
  if (process.env.NODE_ENV === "production" && request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const id = sanitize(request.headers.get("x-request-id")) ?? newId();

  const headers = new Headers(request.headers);
  headers.set("x-request-id", id);

  /* Non-admin author routing is an early UX gate. Admins can reach all panel
     routes; editors and creator-enabled accounts are limited to recipe work.
     The live-role layout and API guards remain the security boundary. */
  const pathname = request.nextUrl.pathname;
  if (
    pathname.startsWith("/api/") &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase()) &&
    isCrossOriginMutation(request.headers, request.nextUrl.origin)
  ) {
    const rejected = NextResponse.json({ error: "cross_origin_request" }, { status: 403 });
    rejected.headers.set("x-request-id", id);
    return applySecurityHeaders(rejected, request);
  }
  // Overwrite any client-supplied value: server layouts use this trusted
  // request path with the LIVE database role to close stale-JWT page leaks.
  headers.set("x-byte-pathname", pathname);
  if (pathname.startsWith("/admin")) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    }).catch(() => null);
    const dest = creatorOnlyRedirect(token?.role as string | undefined, pathname, token?.creatorEnabled === true);
    if (dest) {
      const url = request.nextUrl.clone();
      url.pathname = dest;
      const redirect = NextResponse.redirect(url);
      redirect.headers.set("x-request-id", id);
      return applySecurityHeaders(redirect, request);
    }
  }

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-request-id", id);

  /* Rail E8 — DRAFT PREVIEW responses must never be cached or indexed by any
     layer. Same rule for every /preview/* path (the routes gate auth; this
     is the transport half: no-store + X-Robots-Tag). */
  if (isPreviewPath(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return applySecurityHeaders(response, request);
}

export const config = {
  /* everything except Next internals + static asset extensions */
  matcher: "/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico|.*\\.(?:svg|png|jpe?g|webp|gif|ico|txt|xml|json|woff2?)$).*)",
};
