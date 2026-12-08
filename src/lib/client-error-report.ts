/**
 * Browser-safe structured error reporting for Next.js client error boundaries.
 *
 * Intentionally dependency-free and free of server-only APIs so it can be
 * imported from `"use client"` boundaries (`global-error.tsx`, `error.tsx`)
 * without pulling Node modules into the client bundle.
 *
 * Mirrors `src/lib/logger.ts`'s `setErrorReporter()` seam so an external
 * browser SDK (e.g. Sentry) can be attached later in one place.
 */

export interface ClientErrorDetails {
  name?: string;
  message: string;
  digest?: string;
}

export interface ClientErrorContext {
  surface: string;
  route?: string;
  extra?: Record<string, unknown>;
}

export interface ClientErrorPayload {
  level: "error";
  msg: "client_error_boundary";
  time: string;
  surface: string;
  route?: string;
  digest?: string;
  err: {
    name?: string;
    message: string;
  };
  extra?: Record<string, unknown>;
}

export type ClientErrorReporter = (payload: ClientErrorPayload) => void;

/**
 * Narrow an unknown thrown value into safe, serializable fields.
 * Next.js 16 error boundaries receive `unknown` because client throws need not
 * be `Error` instances, while server errors carry a sanitized `digest`.
 */
export function extractClientError(error: unknown): ClientErrorDetails {
  if (error instanceof Error) {
    const withDigest = error as Error & { digest?: unknown };
    return {
      name: error.name || "Error",
      message: error.message || "Unknown error",
      ...(typeof withDigest.digest === "string" && withDigest.digest.length > 0
        ? { digest: withDigest.digest }
        : {}),
    };
  }

  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    const name = typeof record.name === "string" && record.name.length > 0 ? record.name : undefined;
    const message =
      typeof record.message === "string" && record.message.length > 0
        ? record.message
        : "Unknown error";
    const digest =
      typeof record.digest === "string" && record.digest.length > 0 ? record.digest : undefined;
    return {
      ...(name ? { name } : {}),
      message,
      ...(digest ? { digest } : {}),
    };
  }

  if (typeof error === "string" && error.length > 0) {
    return { message: error };
  }

  return { message: "Unknown error" };
}

const defaultClientReporter: ClientErrorReporter = (payload) => {
  console.error("[BYTE:error-boundary]", payload);
};

let clientReporter: ClientErrorReporter = defaultClientReporter;

/** Replace the client error sink (e.g. browser telemetry or test spy). */
export function setClientErrorReporter(next: ClientErrorReporter): void {
  clientReporter = next;
}

/** Restore the default console.error sink. */
export function resetClientErrorReporter(): void {
  clientReporter = defaultClientReporter;
}

/**
 * Report a caught client/segment error with structured context.
 * Safe to invoke inside `useEffect` in error boundaries; never throws.
 */
export function reportClientError(
  error: unknown,
  context: ClientErrorContext,
): ClientErrorPayload {
  const details = extractClientError(error);
  const route =
    context.route ??
    (typeof window !== "undefined" ? window.location.pathname : undefined);

  const payload: ClientErrorPayload = {
    level: "error",
    msg: "client_error_boundary",
    time: new Date().toISOString(),
    surface: context.surface,
    ...(route ? { route } : {}),
    ...(details.digest ? { digest: details.digest } : {}),
    err: {
      ...(details.name ? { name: details.name } : {}),
      message: details.message,
    },
    ...(context.extra && Object.keys(context.extra).length > 0
      ? { extra: context.extra }
      : {}),
  };

  try {
    clientReporter(payload);
  } catch {
    // Reporting must never crash the error boundary fallback UI.
  }

  return payload;
}
