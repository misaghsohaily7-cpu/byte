import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { readBoundedJson } from "@/lib/bounded-json";
import { logError } from "@/lib/logger";
import {
  PartnerFulfillmentError,
  updateAdminFirstPartyFulfillment,
} from "@/lib/repositories/shop-fulfillments";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    status: z.enum(["PREPARING", "SHIPPED", "DELIVERED"]),
    trackingCode: z.string().trim().max(80).nullable().optional(),
    carrier: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { id } = await params;
  if (!id || id.length > 64) {
    return privateJson({ error: "invalid_input" }, 400);
  }

  const body = await readBoundedJson(request, 8_000);
  if (!body.ok) {
    return privateJson(
      { error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" },
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) {
    return privateJson({ error: "invalid_input" }, 400);
  }

  try {
    const fulfillment = await updateAdminFirstPartyFulfillment(id, parsed.data);
    return privateJson({ fulfillment });
  } catch (error) {
    if (error instanceof PartnerFulfillmentError) {
      const status =
        error.code === "not_found"
          ? 404
          : error.code === "tracking_required"
            ? 400
            : 409;
      return privateJson({ error: error.code }, status);
    }
    logError("[api/admin/orders/[id] PATCH]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return privateJson({ error: "server_error" }, 500);
  }
}
