import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import {
  getAdminClubPolicyBundle,
  publishClubPolicyDraft,
  rollbackClubPolicy,
  saveClubPolicyDraft,
} from "@/lib/club-policy";
import { getClubLaunchReadiness, listPlansAdmin } from "@/lib/repositories/members";

export const dynamic = "force-dynamic";

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save-draft"), expectedRevision: z.number().int().nonnegative(), config: z.unknown() }).strict(),
  z.object({ action: z.literal("publish"), expectedRevision: z.number().int().nonnegative() }).strict(),
  z.object({ action: z.literal("rollback"), expectedRevision: z.number().int().nonnegative(), targetRevision: z.number().int().positive() }).strict(),
]);

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const [policy, plans, readiness] = await Promise.all([
    getAdminClubPolicyBundle(),
    listPlansAdmin(),
    getClubLaunchReadiness(),
  ]);
  return NextResponse.json({ ...policy, plans, readiness }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  try {
    const result = parsed.data.action === "save-draft"
      ? await saveClubPolicyDraft(guard.userId, parsed.data.expectedRevision, parsed.data.config)
      : parsed.data.action === "publish"
        ? await publishClubPolicyDraft(guard.userId, parsed.data.expectedRevision)
        : await rollbackClubPolicy(guard.userId, parsed.data.expectedRevision, parsed.data.targetRevision);

    if (parsed.data.action !== "save-draft") {
      revalidatePath("/tools");
      revalidatePath("/club");
      revalidatePath("/me");
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "club_policy_update_failed";
    if (code === "club_policy_conflict") return NextResponse.json({ error: code }, { status: 409 });
    if (code === "club_policy_draft_missing" || code === "club_policy_revision_missing") {
      return NextResponse.json({ error: code }, { status: 404 });
    }
    if (code === "club_policy_draft_invalid" || code === "invalid_feature_catalog") {
      return NextResponse.json({ error: code }, { status: 422 });
    }
    if (code.startsWith("club_policy_") || code === "ZodError") {
      return NextResponse.json({ error: "invalid_policy" }, { status: 400 });
    }
    return NextResponse.json({ error: "club_policy_update_failed" }, { status: 500 });
  }
}
