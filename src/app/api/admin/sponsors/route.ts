import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { revalidateContent } from "@/lib/revalidate-content";
import { computeSponsorStats, sponsorWriteSchema } from "@/lib/sponsors";
import {
  createAdminSponsor,
  deleteAdminSponsor,
  listAdminSponsors,
  updateAdminSponsor,
} from "@/lib/repositories/sponsors";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const sponsors = await listAdminSponsors();
    return NextResponse.json(
      { sponsors, stats: computeSponsorStats(sponsors) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/admin/sponsors GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = sponsorWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const sponsor = await createAdminSponsor(parsed.data);
    revalidateContent();
    return NextResponse.json({ sponsor }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/sponsors POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = sponsorWriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const sponsor = await updateAdminSponsor(id, parsed.data);
    if (!sponsor) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateContent();
    return NextResponse.json({ sponsor });
  } catch (error) {
    console.error("[api/admin/sponsors PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const deleted = await deleteAdminSponsor(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/sponsors DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
