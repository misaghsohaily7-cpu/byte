import { z } from "zod";
import { v1Error, v1Ok, wrapLegacyResponseAsV1 } from "@/lib/api/v1";
import { readBoundedJson } from "@/lib/bounded-json";
import { logError } from "@/lib/logger";
import { requireLiveMe } from "@/lib/me-guard";
import { revokeAllUserMobileTokens, revokeMobileRefreshToken } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

const logoutSchema = z
  .object({
    refreshToken: z.string().trim().min(20).max(512).optional(),
    allDevices: z.boolean().optional(),
  })
  .strict();

/** POST /api/v1/auth/logout — revoke the current refresh family or all devices for the live user. */
export async function POST(request: Request) {
  const body = await readBoundedJson(request, 4_000);
  if (!body.ok) {
    return v1Error(
      body.reason === "too_large" ? "payload_too_large" : "invalid_json",
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = logoutSchema.safeParse(body.value);
  if (!parsed.success || (!parsed.data.allDevices && !parsed.data.refreshToken)) {
    return v1Error("invalid_input", 400);
  }

  try {
    if (parsed.data.allDevices) {
      const gate = await requireLiveMe();
      if (!gate.ok) return wrapLegacyResponseAsV1(gate.res);
      await revokeAllUserMobileTokens(gate.userId);
      return v1Ok({ revoked: true, scope: "all_devices" }, { cache: "private" });
    }

    await revokeMobileRefreshToken(parsed.data.refreshToken!);
    return v1Ok({ revoked: true, scope: "device" }, { cache: "private" });
  } catch (error) {
    logError("[api/v1/auth/logout POST]", error);
    return v1Error("server_error", 500);
  }
}
