import { z } from "zod";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { readBoundedJson } from "@/lib/bounded-json";
import { logError } from "@/lib/logger";
import { rotateMobileRefreshToken } from "@/lib/mobile-auth";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";

export const dynamic = "force-dynamic";

const refreshSchema = z
  .object({
    refreshToken: z.string().trim().min(20).max(512),
  })
  .strict();

/** POST /api/v1/auth/refresh — rotate refresh token and issue a fresh Bearer access token. */
export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  if (ip !== null && !(await rateLimitAsync(`mobile-refresh:ip:${ip}`, 60, 10 * 60_000))) {
    return v1Error("rate_limited", 429);
  }

  const body = await readBoundedJson(request, 4_000);
  if (!body.ok) {
    return v1Error(
      body.reason === "too_large" ? "payload_too_large" : "invalid_json",
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = refreshSchema.safeParse(body.value);
  if (!parsed.success) {
    return v1Error("invalid_input", 400);
  }

  try {
    const rotated = await rotateMobileRefreshToken(parsed.data.refreshToken, {
      userAgent: request.headers.get("user-agent"),
    });
    if (!rotated.ok) {
      return v1Error(rotated.reason, 401);
    }
    return v1Ok(
      {
        ...rotated.tokens,
        user: rotated.user,
      },
      { cache: "private" },
    );
  } catch (error) {
    logError("[api/v1/auth/refresh POST]", error);
    return v1Error("server_error", 500);
  }
}
