import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { syncCanonicalTags } from "@/lib/repositories/taxonomy";

/** Admin-only, additive reconciliation with the canonical tag registry. */
export async function POST() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  try {
    const result = await syncCanonicalTags();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/admin/tags/sync POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
