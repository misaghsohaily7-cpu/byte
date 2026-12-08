import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { couponWriteSchema, normalizeCouponCode } from "@/lib/coupons";
import {
  createAdminCoupon,
  deleteAdminCoupon,
  listAdminCoupons,
  updateAdminCoupon,
} from "@/lib/repositories/coupons";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const coupons = await listAdminCoupons();
    return NextResponse.json({ coupons }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/coupons GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = couponWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const coupon = await createAdminCoupon(parsed.data);
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "coupon_already_exists") {
      return NextResponse.json({ error: "coupon_already_exists" }, { status: 409 });
    }
    console.error("[api/admin/coupons POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const originalCode =
    typeof body.originalCode === "string" && body.originalCode.trim()
      ? normalizeCouponCode(body.originalCode)
      : typeof body.code === "string" && body.code.trim()
        ? normalizeCouponCode(body.code)
        : "";
  if (!originalCode) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = couponWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const coupon = await updateAdminCoupon(originalCode, parsed.data);
    if (!coupon) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ coupon });
  } catch (error) {
    if (error instanceof Error && error.message === "coupon_already_exists") {
      return NextResponse.json({ error: "coupon_already_exists" }, { status: 409 });
    }
    console.error("[api/admin/coupons PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const code = new URL(request.url).searchParams.get("code")?.trim() ?? "";
  if (!code) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const deleted = await deleteAdminCoupon(code);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/coupons DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
