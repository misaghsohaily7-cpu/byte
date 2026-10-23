import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  commitImport,
  dryRunImport,
  IMPORT_TYPES,
  type ImportType,
} from "@/lib/import/import";

/**
 * POST /api/admin/import (R4c-2) — panel gated.
 * Body: { type, mode: "dry-run" | "commit", rows: unknown[] }
 *  dry-run → per-row { key, ok, error } preview (with skip notices)
 *  commit  → { created, updated, skipped, failed }  (conflicts skip unless an ingredient explicitly requests update_existing)
 * Hard cap: 200 rows per call.
 */
const schema = z.object({
  type: z.enum(IMPORT_TYPES),
  mode: z.enum(["dry-run", "commit"]),
  rows: z.array(z.unknown()).max(200),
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
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { type, mode, rows } = parsed.data as {
    type: ImportType;
    mode: "dry-run" | "commit";
    rows: unknown[];
  };
  try {
    if (mode === "dry-run") {
      const results = await dryRunImport(type, rows);
      return NextResponse.json({ results });
    }
    const summary = await commitImport(type, rows);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("[api/admin/import]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
