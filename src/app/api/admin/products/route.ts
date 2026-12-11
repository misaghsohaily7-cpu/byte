import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { createAdminProduct, listAdminProducts } from "@/lib/repositories/products";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/products (R4b-2) — GET list (2 queries) / POST draft create.
 */
export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const result = await listAdminProducts({
      q: url.searchParams.get("q") ?? undefined,
      page: Number(url.searchParams.get("page") ?? 1) || 1,
      pageSize: [10, 20, 50].includes(Number(url.searchParams.get("pageSize"))) ? Number(url.searchParams.get("pageSize")) : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/admin/products GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  nameFa: z.string().trim().min(2).max(140),
  nameEn: z.string().trim().min(2).max(140),
  slug: z.string().trim().max(80).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
});

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const created = await createAdminProduct(parsed.data);
    revalidateContent();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/products POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
