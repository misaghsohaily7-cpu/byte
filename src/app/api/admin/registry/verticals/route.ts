import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  createRegistryVertical,
  listRegistryVerticals,
  VERTICAL_COLOR_TOKENS,
} from "@/lib/repositories/registry";

/**
 * /api/admin/registry/verticals (B5) — GET list (with content usage
 * counts) / POST create with an EXPLICIT natural-key id (immutable after
 * creation).
 *
 * Color is constrained to the five tokens the public mapper
 * (src/lib/vertical-colors.ts) understands — unknown tokens silently fall
 * back to mustard in the UI, so they are refused here instead.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | id_taken | server_error
 */

const createSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/, "invalid_id"),
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  color: z.enum(VERTICAL_COLOR_TOKENS),
  taglineFa: z.string().max(200).default(""),
  taglineEn: z.string().max(200).default(""),
  // ONT1 — bilingual hero subtitle (nullable, ≤160 — SUBTITLE_MAX)
  subtitleFa: z.string().trim().max(160).nullish(),
  subtitleEn: z.string().trim().max(160).nullish(),
});

export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    return NextResponse.json({ verticals: await listRegistryVerticals() });
  } catch (error) {
    console.error("[api/admin/registry/verticals GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = await createRegistryVertical(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 409 });
    }
    return NextResponse.json({ vertical: result.vertical }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/registry/verticals POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
