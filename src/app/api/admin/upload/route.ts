import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import { validateUploadWithBytes } from "@/lib/upload/validate";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomUUID } from "crypto";

/**
 * POST /api/admin/upload (B6) — minimal dependency-free image upload for
 * the editor primary-image fields. Guarded by requirePanel().
 *
 * Validation (pure rules in @/lib/upload/validate — Rail 7 tested):
 * MIME (jpeg/png/webp) → size ≤5MB → extension → magic-byte cross-check
 * (a .jpg full of PDF bytes is refused — the filename/MIME pair lies).
 * Filename = `${Date.now()}-${randomUUID()}${ext}` — no user input reaches
 * the path, so directory traversal is impossible.
 * H2 — rate limit: 40 uploads / 10 min / user (upload-flood hardening).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | no_file | invalid_type | too_large |
 *   invalid_extension | empty_file | magic_mismatch | rate_limited |
 *   server_error
 */

/** The stored name is generated — the only user-descended part is the ext. */
function storedName(ext: string): string {
  return `${Date.now()}-${randomUUID()}${ext}`;
}

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  if (!rateLimit(`a-upload:${guard.userId}`, 40, 10 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) return NextResponse.json({ error: "no_file" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const check = validateUploadWithBytes({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      buffer,
    });
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    const filename = `${Date.now()}-${randomUUID()}${check.ext}`;
    const uploadDir = join(process.cwd(), "public", "uploads");
    await mkdir(uploadDir, { recursive: true });

    await writeFile(join(uploadDir, filename), buffer);

    return NextResponse.json({ url: `/uploads/${filename}` });
  } catch (error) {
    console.error("[upload] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
