import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartner } from "@/lib/partner-guard";
import { createPartnerRecipe, listPartnerRecipes } from "@/lib/repositories/partners";

/**
 * PHASE 3A — partner recipe surface (requirePartner = approved only).
 * GET  /api/partner/recipes   — own recipes with moderation badges
 * POST /api/partner/recipes   — create (minimal form; lands approvalStatus="pending").
 * Decision: partner recipes start WITHOUT variations — the public family
 * page renders them fine (all variation access is optional-chained) and
 * BYTE editors can enrich the formula after approval if wanted.
 */

const createSchema = z.object({
  titleFa: z.string().trim().min(2).max(120),
  titleEn: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(80).optional(),
  verticalId: z.string().trim().min(1).max(50),
  descriptionFa: z.string().trim().max(2000).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  image: z.string().trim().max(300).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  difficulty: z.enum(["easy", "medium", "advanced"]).optional(),
  prepMin: z.number().int().min(0).max(6000).optional(),
  cookMin: z.number().int().min(0).max(6000).optional(),
});

export async function GET() {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;
  const recipes = await listPartnerRecipes(guard.partner.id);
  return NextResponse.json({ recipes });
}

export async function POST(request: Request) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const body = await request.json().catch(() => null);
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const result = await createPartnerRecipe(guard.partner.id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("[partner/recipes] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
