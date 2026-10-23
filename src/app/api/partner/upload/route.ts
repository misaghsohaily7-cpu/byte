import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/partner-guard";
import { rateLimit } from "@/lib/rate-limit";
import { validateUpload, validateUploadWithBytes } from "@/lib/upload/validate";
import { getStorage, safeKey } from "@/lib/storage";

/**
 * POST /api/partner/upload (PHASE 3A) — partner logo upload.
 * Uses the same MIME, size, extension and magic-byte checks as admin uploads,
 * then writes through the shared storage adapter.
 * Guard: requireSessionUser. Access: applicants (no Partner yet, they need
 * it for the apply form) and existing partners of ANY status — the public
 * file is inert until referenced by an approved profile.
 * H2 — rate limit: 20 uploads / 10 min / user (upload-flood hardening).
 */

export async function POST(request: Request) {
  const guard = await requireSessionUser();
  if (!guard.ok) return guard.res;

  if (!rateLimit(`p-upload:${guard.userId}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) return NextResponse.json({ error: "no_file" }, { status: 400 });
    const basicCheck = validateUpload({ name: file.name, mimeType: file.type, size: file.size });
    if (!basicCheck.ok) return NextResponse.json({ error: basicCheck.error }, { status: 400 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const validation = validateUploadWithBytes({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      buffer,
    });
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

    const stored = await getStorage().put(safeKey(file.name, validation.mime), buffer, validation.mime);
    return NextResponse.json({ url: stored.url });
  } catch (error) {
    console.error("[partner/upload] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
