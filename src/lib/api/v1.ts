import { NextResponse } from "next/server";

export const API_VERSION = "v1" as const;

export type V1CacheMode = "public" | "private";

function applyV1Headers(headers: Headers, cache: V1CacheMode) {
  headers.set("X-API-Version", API_VERSION);
  if (cache === "public") {
    headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    headers.set("Vary", "Cookie, Authorization");
  } else {
    headers.set("Cache-Control", "private, no-store, max-age=0");
  }
}

/** Return a uniform versioned success payload with explicit cache headers. */
export function v1Ok<T>(
  data: T,
  opts: { status?: number; cache?: V1CacheMode } = {},
): NextResponse {
  const res = NextResponse.json(
    { ok: true, apiVersion: API_VERSION, data },
    { status: opts.status ?? 200 },
  );
  applyV1Headers(res.headers, opts.cache ?? "private");
  return res;
}

/** Return a uniform non-cacheable versioned error payload. */
export function v1Error(
  error: string,
  status: number,
  details?: Record<string, unknown>,
): NextResponse {
  const payload: Record<string, unknown> = {
    ok: false,
    apiVersion: API_VERSION,
    error,
    ...(details && Object.keys(details).length > 0 ? { details } : {}),
  };
  const res = NextResponse.json(payload, { status });
  applyV1Headers(res.headers, "private");
  return res;
}

/** Parse bounded `?page=` and `?pageSize=` query params for list endpoints. */
export function parsePagination(
  searchParams: URLSearchParams,
  defaultPageSize = 24,
): { page: number; pageSize: number } {
  const rawPage = Number(searchParams.get("page"));
  const rawSize = Number(searchParams.get("pageSize") ?? searchParams.get("page-size"));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.min(60, Math.floor(rawSize))
      : defaultPageSize;
  return { page, pageSize };
}

/** Wrap a legacy JSON Response into the canonical `/api/v1` envelope without duplicating logic. */
export async function wrapLegacyResponseAsV1(res: Response): Promise<NextResponse> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok) {
    return v1Ok(body ?? {}, { status: res.status, cache: "private" });
  }
  const error =
    body && typeof body.error === "string" && body.error.trim()
      ? body.error
      : "request_failed";
  const details: Record<string, unknown> = {};
  if (body) {
    for (const [key, value] of Object.entries(body)) {
      if (key !== "error") details[key] = value;
    }
  }
  return v1Error(error, res.status, Object.keys(details).length > 0 ? details : undefined);
}
