import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { adCampaignWriteSchema } from "@/lib/ads";
import {
  createAdminAdCampaign,
  listAdminAdCampaigns,
} from "@/lib/repositories/ads";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const campaigns = await listAdminAdCampaigns();
    return NextResponse.json({ campaigns }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/ads GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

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
    const campaign = await createAdminAdCampaign(parsed.data);
    revalidateContent();
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/ads POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
