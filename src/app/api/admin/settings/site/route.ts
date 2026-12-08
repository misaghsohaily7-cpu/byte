import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { revalidateContent } from "@/lib/revalidate-content";
import { getSiteConfig, saveSiteConfig, siteConfigSchema } from "@/lib/site-config";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const config = await getSiteConfig();
    return NextResponse.json({ config }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/settings/site GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = siteConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await saveSiteConfig(parsed.data);
    revalidateContent();
    return NextResponse.json({ config: parsed.data });
  } catch (error) {
    console.error("[api/admin/settings/site PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
