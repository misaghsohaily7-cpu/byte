/**
 * BYTE — STRUCTURED LOGGER (MEGA P5). Dependency-free by policy: one JSON
 * object per line on the Node console, machine-greppable from a terminal or
 * a log file. No third-party SDK, no network calls.
 *
 * Shape: { level, msg, time, requestId?, ms?, err?, ...context }
 *   requestId — the x-request-id the proxy (src/proxy.ts, Next 16's
 *               middleware-successor) attaches to every non-asset request;
 *               pass it through from a route's headers()/request so a line
 *               correlates with the request it served.
 *   ms        — caller-measured duration (the route knows what it timed).
 *   err       — serialized error (name/message/stack head).
 *
 * ERROR REPORT HOOK — `reportError()` is THE single seam for external
 * error services (Sentry). Today it only logs; wiring Sentry later means
 * implementing `setErrorReporter()` once — call sites never change and no
 * SDK enters the bundle until a DSN exists (see ARCHITECTURE.md §10).
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  requestId?: string | null;
  ms?: number;
  [key: string]: unknown;
}

type Reporter = (level: LogLevel, msg: string, ctx: LogContext, err?: unknown) => void;

function errFields(error: unknown): Record<string, unknown> | undefined {
  if (error === undefined || error === null) return undefined;
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      /* first frames only — full stacks flood single-line logs */
      stack: error.stack?.split("\n").slice(1, 5).join(" <- ").trim(),
    };
  }
  return { message: String(error) };
}

const defaultReporter: Reporter = (level, msg, ctx, error) => {
  const line = JSON.stringify({
    level,
    msg,
    time: new Date().toISOString(),
    ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
    ...(ctx.ms !== undefined ? { ms: ctx.ms } : {}),
    ...(errFields(error) ? { err: errFields(error) } : {}),
    ...Object.fromEntries(
      Object.entries(ctx).filter(
        ([k]) => k !== "requestId" && k !== "ms" && ctx[k] !== undefined,
      ),
    ),
  });
  /* console.error for error level keeps stream routing conventional */
  if (level === "error") console.error(line);
  else console.log(line);
};

let reporter: Reporter = defaultReporter;

/** Replace the sink (Sentry wiring point). Restore with resetReporter(). */
export function setErrorReporter(next: Reporter): void {
  reporter = next;
}
export function resetReporter(): void {
  reporter = defaultReporter;
}

export function log(level: LogLevel, msg: string, ctx: LogContext = {}, error?: unknown): void {
  reporter(level, msg, ctx, error);
}

/** The call-site convention for API catch blocks (replaces bare console.error). */
export function logError(msg: string, error: unknown, ctx: LogContext = {}): void {
  reporter("error", msg, ctx, error);
}

/**
 * THE error-report hook. Currently identical to logError; a future
 * setErrorReporter() implementation forwards to Sentry with the same
 * (error, context) contract — so NO call site needs to change.
 */
export function reportError(error: unknown, context: { msg?: string } & LogContext = {}): void {
  const { msg = "unhandled", ...rest } = context;
  reporter("error", msg, rest, error);
}
