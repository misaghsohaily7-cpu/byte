import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { isArticleSlugTaken, suggestArticleSlug } from "@/lib/repositories/articles";

export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const titleEn = url.searchParams.get("titleEn") ?? "";
  const excludeId = url.searchParams.get("excludeId") ?? undefined;
  if (!slug && !titleEn) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const target = slug || (await suggestArticleSlug(titleEn));
    const taken = await isArticleSlugTaken(target, excludeId);
    const suggestion = taken ? await suggestArticleSlug(titleEn || target) : target;
    return NextResponse.json({ taken, suggestion });
  } catch (error) {
    console.error("[api/admin/articles/slug-check]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
