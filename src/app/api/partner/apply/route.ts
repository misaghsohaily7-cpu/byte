import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/partner-guard";
import { rateLimit } from "@/lib/rate-limit";
import { applyPartner, getPartnerByUserId } from "@/lib/repositories/partners";
import { isSafeExternalUrl } from "@/lib/safe-external-url";

/**
 * POST /api/partner/apply (PHASE 3A) — submit a partner application.
 * One partner per user (409 when one already exists — any status).
 * Creates the Partner row with status="pending"; an admin approves from
 * /admin/partners. Guard: requireSessionUser (any active signed-in user).
 * H2 — rate limit: 5 applications / 15 min / user (submission-spam cap).
 */

const applySchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(80).optional(),
  bioFa: z.string().trim().max(500).optional().nullable(),
  bioEn: z.string().trim().max(500).optional().nullable(),
  storyFa: z.string().trim().max(5000).optional().nullable(),
  storyEn: z.string().trim().max(5000).optional().nullable(),
  website: z.string().trim().max(200).refine(isSafeExternalUrl, "Must be an absolute HTTP(S) URL").optional().nullable(),
  instagram: z.string().trim().max(100).optional().nullable(),
  logoUrl: z.string().trim().max(300).optional().nullable(),
  verticalIds: z.array(z.string().trim().min(1)).max(10).default([]),
});

export async function POST(request: Request) {
  const guard = await requireSessionUser();
  if (!guard.ok) return guard.res;

  if (!rateLimit(`p-apply:${guard.userId}`, 5, 15 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = applySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    const existing = await getPartnerByUserId(guard.userId);
    if (existing) {
      return NextResponse.json({ error: "already_partner", slug: existing.slug }, { status: 409 });
    }

    const created = await applyPartner({ userId: guard.userId, ...parsed.data });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[partner/apply] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
