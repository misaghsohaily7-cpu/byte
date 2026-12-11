import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  getPartnerSettlementOverview,
  PartnerSettlementError,
  recordPartnerSettlement,
  recordPartnerSettlementInputSchema,
} from "@/lib/repositories/partner-settlements";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const partnerId = new URL(request.url).searchParams.get("partnerId")?.trim() || undefined;
    const overview = await getPartnerSettlementOverview(partnerId);
    return NextResponse.json(overview, { headers: NO_STORE });
  } catch (error) {
    console.error("[api/admin/partners/settlements GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = recordPartnerSettlementInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    const settlement = await recordPartnerSettlement({
      partnerId: parsed.data.partnerId,
      fulfillmentIds: parsed.data.fulfillmentIds,
      referenceCode: parsed.data.referenceCode,
      note: parsed.data.note ?? null,
      adminUserId: guard.userId,
    });
    return NextResponse.json({ settlement }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof PartnerSettlementError) {
      const status =
        error.code === "partner_not_found"
          ? 404
          : error.code === "already_settled"
            ? 409
            : 400;
      return NextResponse.json({ error: error.code }, { status, headers: NO_STORE });
    }
    console.error("[api/admin/partners/settlements POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}
