import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { db } from "@/lib/db";
import { canUseClubFeature, getClubPolicy, getFeaturePolicy } from "@/lib/club-policy";
import { resolveViewer } from "@/lib/membership";

/**
 * /api/me/formulas — server copy of MY_FORMULAS.DAT (C5-2).
 *
 * GET   → SavedFormula[] (deserialized, newest ts first)
 * POST  → { mode: "merge", formulas: [...] } — newest-ts-wins upsert per key,
 *         returns the full merged list (capped at 24, newest first).
 * DELETE /api/me/formulas?key=… — remove one, returns the full list.
 *
 * Error contract (JSON): { error: "code" } — invalid_input | server_error
 */

const DEFAULT_CAP = 24;

const anchorSchema = z
  .object({
    /* H2 — sane upper bounds on the saved gram anchors (1 t flour is plenty) */
    flourG: z.number().finite().min(0).max(1_000_000).optional(),
    totalG: z.number().finite().min(0).max(1_000_000).optional(),
    pieces: z.number().finite().min(0).max(100_000).optional(),
    pieceG: z.number().finite().min(0).max(1_000_000).optional(),
  })
  .partial()
  .transform((a) => ({
    ...(a.flourG !== undefined ? { flourG: a.flourG } : {}),
    ...(a.totalG !== undefined ? { totalG: a.totalG } : {}),
    ...(a.pieces !== undefined ? { pieces: a.pieces } : {}),
    ...(a.pieceG !== undefined ? { pieceG: a.pieceG } : {}),
  }));

const formulaSchema = z.object({
  key: z.string().trim().min(1).max(120),
  ts: z.number().int().nonnegative(),
  label_fa: z.string().trim().min(1).max(160),
  label_en: z.string().trim().min(1).max(160),
  mode: z.enum(["flour", "total", "pieces"]),
  pcts: z.array(z.number().finite().min(0).max(1000)).min(1).max(40),
  anchor: anchorSchema,
});

const postSchema = z.object({
  mode: z.literal("merge"),
  formulas: z.array(formulaSchema).max(100),
});

/** Serialize one client formula into a SavedFormula row payload. */
function toRow(userId: string, f: z.infer<typeof formulaSchema>) {
  return {
    userId,
    key: f.key,
    ts: BigInt(f.ts), // epoch ms — BIGINT column
    labelsJson: JSON.stringify({ label_fa: f.label_fa, label_en: f.label_en }),
    mode: f.mode,
    pctsJson: JSON.stringify(f.pcts),
    anchorJson: JSON.stringify(f.anchor),
  };
}

/** Deserialize a DB row back into the client shape (defensive parse). */
function fromRow(row: {
  key: string;
  ts: bigint | number;
  createdAt: Date;
  labelsJson: string;
  mode: string;
  pctsJson: string;
  anchorJson: string;
}) {
  try {
    const labels = JSON.parse(row.labelsJson) as { label_fa?: unknown; label_en?: unknown };
    const pcts = JSON.parse(row.pctsJson) as unknown;
    const anchor = JSON.parse(row.anchorJson) as unknown;
    return {
      key: row.key,
      ts: Number(row.ts) || row.createdAt.getTime(),
      label_fa: typeof labels.label_fa === "string" ? labels.label_fa : row.key,
      label_en: typeof labels.label_en === "string" ? labels.label_en : row.key,
      mode: (row.mode === "flour" || row.mode === "total" || row.mode === "pieces"
        ? row.mode
        : "pieces") as "flour" | "total" | "pieces",
      pcts: Array.isArray(pcts) ? pcts.filter((p): p is number => typeof p === "number") : [],
      anchor: (typeof anchor === "object" && anchor !== null ? anchor : {}) as Record<string, number>,
    };
  } catch {
    return null; // corrupted row — skip it, never break the shelf
  }
}

async function listRows(userId: string, cap = DEFAULT_CAP) {
  const rows = await db.savedFormula.findMany({ where: { userId }, orderBy: { ts: "desc" }, take: cap });
  return rows
    .map(fromRow)
    .filter((f): f is NonNullable<ReturnType<typeof fromRow>> => f !== null)
    .slice(0, cap);
}

async function guard() {
  const gate = await requireLiveMe();
  if (!gate.ok) return null;
  return gate.userId;
}

export async function GET() {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const policy = await getClubPolicy();
    return NextResponse.json(await listRows(userId, policy.savedFormulaLimit));
  } catch (error) {
    console.error("[api/me/formulas GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const [policy, viewer] = await Promise.all([getClubPolicy(), resolveViewer()]);
  const feature = getFeaturePolicy(policy, "saved-formulas");
  if (viewer.userId !== userId || !canUseClubFeature(feature, viewer.accessLevel, viewer.entitlementSnapshot, { type: "feature", key: "saved-formulas" })) {
    return NextResponse.json({ error: "membership_required" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const cap = policy.savedFormulaLimit;

  try {
    await db.$transaction(async (tx) => {
      const existingRows = await tx.savedFormula.findMany({ where: { userId }, select: { key: true, ts: true } });
      const existingByKey = new Map(existingRows.map((row) => [row.key, row.ts]));
      const newKeys = new Set(parsed.data.formulas.map((f) => f.key).filter((key) => !existingByKey.has(key)));
      // Owners can still refresh an existing shelf after an admin lowers the
      // cap. The cap only blocks adding new keys once the account is at it.
      if (newKeys.size > 0 && existingRows.length + newKeys.size > cap) throw new Error("formula_limit_reached");

      for (const f of parsed.data.formulas) {
        const currentTs = existingByKey.get(f.key);
        // Newest-wins remains unchanged; updating existing formulas is allowed
        // even when the owner lowers the cap below the current shelf size.
        if (currentTs === undefined || f.ts > currentTs) {
          await tx.savedFormula.upsert({
            where: { userId_key: { userId, key: f.key } },
            create: toRow(userId, f),
            update: toRow(userId, f),
          });
        }
      }
    }, { isolationLevel: "Serializable" });
    return NextResponse.json(await listRows(userId, cap), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "formula_limit_reached") {
      return NextResponse.json({ error: "formula_limit_reached", limit: cap }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    console.error("[api/me/formulas POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const key = new URL(request.url).searchParams.get("key")?.trim();
  if (!key || key.length > 120) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await db.savedFormula.deleteMany({ where: { userId, key } });
    const policy = await getClubPolicy();
    return NextResponse.json(await listRows(userId, policy.savedFormulaLimit), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[api/me/formulas DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
