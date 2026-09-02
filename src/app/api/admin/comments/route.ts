import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import {
  getCommentCounts,
  isCommentStatus,
  listAdminComments,
} from "@/lib/repositories/comments";

/**
 * GET /api/admin/comments (R5a item 4) — moderation list.
 *
 *   ?scope=counts            → { counts } only (nav badge; 1 query)
 *   ?status=all|published|hidden  → { rows, counts } (latest first)
 *
 * Panel-role gated (requirePanel). Reads go through the comments
 * repository — no Prisma here.
 */
export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const url = new URL(request.url);
  if (url.searchParams.get("scope") === "counts") {
    return NextResponse.json({ counts: await getCommentCounts() });
  }

  const statusParam = url.searchParams.get("status") ?? "all";
  const status = statusParam === "all" || isCommentStatus(statusParam) ? statusParam : "all";
  const { rows, counts } = await listAdminComments({ status });
  return NextResponse.json({ rows, counts });
}
