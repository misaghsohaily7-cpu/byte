import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { isGatingEnabled, setGatingEnabled } from "@/lib/settings";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/settings/gating (R5b Phase 3) — the BYTE CLUB gating switch.
 * Panel-guarded; every flip fires the full revalidate sweep so ISR shells
 * re-bake with the new state (ON → per-request gated rendering; OFF →
 * today's static pages, byte for byte).
 *
 * GET  → { enabled }
 * PATCH { enabled: boolean } → { enabled }
 */
const patchSchema = z.object({ enabled: z.boolean() });

export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  return NextResponse.json({ enabled: await isGatingEnabled() });
}

export async function PATCH(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  await setGatingEnabled(parsed.data.enabled);
  revalidateContent(); // full sweep — the gating flag affects every (site) shell
  return NextResponse.json({ enabled: parsed.data.enabled });
}
