import { NextResponse } from "next/server";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import { validateUpload, validateUploadWithBytes } from "@/lib/upload/validate";
import { getStorage, safeKey } from "@/lib/storage";

/**
 * POST /api/admin/upload (B6) — minimal dependency-free image upload for
 * the editor primary-image fields. Guarded by the authoring-role guard; this
 * upload endpoint does not grant access to the shared media library.
 *
 * Validation (pure rules in @/lib/upload/validate — Rail 7 tested):
 * MIME (jpeg/png/webp) → size ≤5MB → extension → magic-byte cross-check
 * (a .jpg full of PDF bytes is refused — the filename/MIME pair lies).
 * A generated storage key keeps user input out of the filesystem path.
 * H2 — rate limit: 40 uploads / 10 min / user (upload-flood hardening).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | no_file | invalid_type | too_large |
 *   invalid_extension | empty_file | magic_mismatch | rate_limited |
 *   server_error
 */

export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;

  if (!rateLimit(`a-upload:${guard.userId}`, 40, 10 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) return NextResponse.json({ error: "no_file" }, { status: 400 });

    const basicCheck = validateUpload({ name: file.name, mimeType: file.type, size: file.size });
    if (!basicCheck.ok) return NextResponse.json({ error: basicCheck.error }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const check = validateUploadWithBytes({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      buffer,
    });
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    const stored = await getStorage().put(safeKey(file.name, check.mime), buffer, check.mime);
    return NextResponse.json({ url: stored.url });
  } catch (error) {
    console.error("[upload] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
