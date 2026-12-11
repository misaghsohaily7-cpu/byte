import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";
import { validateCouponForCheckout } from "@/lib/repositories/coupons";

export const dynamic = "force-dynamic";

const validateRequestSchema = z
  .object({
    code: z.string().trim().min(1).max(40),
    scope: z.enum(["club", "shop"]),
    subtotalToman: z
      .union([
        z.number().int().min(0).max(2_000_000_000),
        z.string().trim().regex(/^\d{1,12}$/),
      ])
      .transform((val) => BigInt(val)),
  })
  .strict();

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  if (ip) {
    if (!(await rateLimitAsync(`coupon-validate:ip:${ip}`, 30, 10 * 60_000))) {
      return noStoreJson({ error: "rate_limited" }, 429);
    }
  } else if (!(await rateLimitAsync("coupon-validate:unattributed", 60, 10 * 60_000))) {
    return noStoreJson({ error: "rate_limited" }, 429);
  }

  const body = await readBoundedJson(request, 8_000);
  if (!body.ok) {
    return noStoreJson(
      { error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" },
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = validateRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return noStoreJson({ error: "invalid_input" }, 400);
  }

  try {
    const result = await validateCouponForCheckout({
      code: parsed.data.code,
      scope: parsed.data.scope,
      subtotalToman: parsed.data.subtotalToman,
    });

    if (!result.valid) {
      return noStoreJson({
        valid: false,
        discountToman: "0",
        labelFa: result.labelFa,
        labelEn: result.labelEn,
        reason: result.reason ?? "not_found",
      });
    }

    return noStoreJson({
      valid: true,
      code: result.coupon?.code,
      discountToman: result.discountToman.toString(),
      labelFa: result.labelFa,
      labelEn: result.labelEn,
    });
  } catch (error) {
    console.error("[api/coupons/validate POST]", error);
    return noStoreJson({ error: "server_error" }, 500);
  }
}
