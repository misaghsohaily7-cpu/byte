import { NextResponse } from "next/server";
import { requirePartner } from "@/lib/partner-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { validateUpload, validateUploadWithBytes, MAX_UPLOAD_SIZE } from "@/lib/upload/validate";
import { getStorage, safeKey } from "@/lib/storage";
import { bufferRequestBodyBounded, hasMultipartBoundary } from "@/lib/request-security";


const MAX_MULTIPART_BODY = MAX_UPLOAD_SIZE + 128 * 1024;

/**
 * POST /api/partner/upload (PHASE 3A) — partner media upload.
 * Uses the same MIME, size, extension and magic-byte checks as admin uploads,
 * then writes through the shared storage adapter.
 * Guard: requirePartner (approved partners only — blocks arbitrary user uploads).
 * H2 — rate limit: 20 uploads / 10 min / user (upload-flood hardening).
 */

export async function POST(request: Request) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  if (!(await rateLimitAsync(`p-upload:${guard.userId}`, 20, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  if (!hasMultipartBoundary(request.headers.get("content-type"))) {
    return NextResponse.json({ error: "invalid_type" }, { status: 415 });
  }
  const bounded = await bufferRequestBodyBounded(request, MAX_MULTIPART_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });

  try {
    let formData: FormData;
    try {
      formData = await bounded.request.formData();
    } catch {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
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
