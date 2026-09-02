import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { isProductSlugTaken, suggestProductSlug } from "@/lib/repositories/products";

export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const nameEn = url.searchParams.get("nameEn") ?? "";
  const excludeId = url.searchParams.get("excludeId") ?? undefined;
  if (!slug && !nameEn) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const target = slug || (await suggestProductSlug(nameEn));
    const taken = await isProductSlugTaken(target, excludeId);
    const suggestion = taken ? await suggestProductSlug(nameEn || target) : target;
    return NextResponse.json({ taken, suggestion });
  } catch (error) {
    console.error("[api/admin/products/slug-check]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
