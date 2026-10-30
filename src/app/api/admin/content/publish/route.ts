import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  setContentPublished,
  type ContentKind,
} from "@/lib/repositories/content";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * POST /api/admin/content/publish (B1) — publish-state toggle for the
 * /admin/content overview.
 *
 * Body: { entityType: "recipe" | "article" | "product", id, published }
 *
 * Guard: requirePanel() (src/lib/admin-guard.ts) — session identity + LIVE
 * panel role (admin | editor | legacy staff) + session-version check; the
 * same pattern every other admin API uses. A plain "user" role gets a real
 * 403 here.
 *
 * Write: ONLY the master `published` flag via the content repository.
 * After a successful write the established revalidateContent() engine
 * (src/lib/revalidate-content.ts) purges the full public content surface —
 * the same mechanism the R4b per-item publish routes use — scoped to the
 * row's tag slugs.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found | server_error
 */

const publishSchema = z.object({
  entityType: z.enum(["recipe", "article", "product"]),
  id: z.string().min(1).max(64),
  published: z.boolean(),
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

  const parsed = publishSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const { entityType, id, published } = parsed.data;
    const result = await setContentPublished(
      entityType as ContentKind,
      id,
      published,
      guard.userId,
    );
    if (!result) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // full content-surface sweep (listings, details, sitemap) + the row's
    // tag pages — same propagation rule as the per-item publish routes
    revalidateContent({ tags: result.tagSlugs });

    return NextResponse.json({ id: result.id, published: result.published });
  } catch (error) {
    if (error instanceof Error && error.message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    console.error("[api/admin/content/publish]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
