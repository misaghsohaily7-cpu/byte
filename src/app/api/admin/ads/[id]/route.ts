import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { adCampaignWriteSchema } from "@/lib/ads";
import {
  deleteAdminAdCampaign,
  updateAdminAdCampaign,
} from "@/lib/repositories/ads";
import { revalidateContent } from "@/lib/revalidate-content";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = adCampaignWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const campaign = await updateAdminAdCampaign(id, parsed.data);
    if (!campaign) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateContent();
    return NextResponse.json({ campaign });
  } catch (error) {
    console.error("[api/admin/ads PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { id } = await context.params;
  try {
    const deleted = await deleteAdminAdCampaign(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/ads DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
