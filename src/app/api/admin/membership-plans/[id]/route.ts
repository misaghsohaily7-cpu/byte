import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { updatePlanForAdmin } from "@/lib/repositories/members";
import { db } from "@/lib/db";

const patchSchema = z.object({
  priceToman: z.number().int().min(10_000).max(100_000_000),
  isActive: z.boolean(),
  nameFa: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  descriptionFa: z.string().trim().max(500).optional(),
  descriptionEn: z.string().trim().max(500).optional(),
  badgeFa: z.string().trim().max(40).nullable().optional(),
  badgeEn: z.string().trim().max(40).nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  featuresFa: z.array(z.string().trim().min(1).max(180)).max(20),
  featuresEn: z.array(z.string().trim().min(1).max(180)).max(20),
}).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const plan = await db.membershipPlan.findUnique({ where: { id }, select: { accessLevel: true } });
  if (!plan) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const saved = await updatePlanForAdmin({
    id,
    actorId: guard.userId,
    priceAmount: parsed.data.priceToman,
    isActive: parsed.data.isActive,
    nameFa: parsed.data.nameFa,
    nameEn: parsed.data.nameEn,
    descriptionFa: parsed.data.descriptionFa,
    descriptionEn: parsed.data.descriptionEn,
    badgeFa: parsed.data.badgeFa,
    badgeEn: parsed.data.badgeEn,
    sortOrder: parsed.data.sortOrder,
    featuresFa: parsed.data.featuresFa,
    featuresEn: parsed.data.featuresEn,
  });
  if (!saved) return NextResponse.json({ error: "not_found" }, { status: 404 });
  revalidatePath("/club");
  return NextResponse.json({ ok: true });
}
