import { NextResponse } from "next/server";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  MAX_VIDEO_UPLOAD_SIZE,
  validateVideoUpload,
  validateVideoUploadWithBytes,
} from "@/lib/upload/validate-video";
import { getStorage, safeKey } from "@/lib/storage";
import { bufferRequestBodyBounded, hasMultipartBoundary } from "@/lib/request-security";

const MAX_MULTIPART_BODY = MAX_VIDEO_UPLOAD_SIZE + 256 * 1024;

/**
 * POST /api/admin/upload/video — self-hosted video upload endpoint for BYTE admins & creators.
 * Stores MP4 / WebM / MOV files via the configured StorageProvider (local `/uploads/` or S3/R2/ArvanCloud).
 */
export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;

  if (!(await rateLimitAsync(`a-video-upload:${guard.userId}`, 15, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  if (!hasMultipartBoundary(request.headers.get("content-type"))) {
    return NextResponse.json({ error: "invalid_type" }, { status: 415 });
  }

  const bounded = await bufferRequestBodyBounded(request, MAX_MULTIPART_BODY);
  if (!bounded.ok) {
    return NextResponse.json({ error: bounded.error }, { status: bounded.status });
  }

  try {
    let formData: FormData;
    try {
      formData = await bounded.request.formData();
    } catch {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "no_file" }, { status: 400 });
    }

    const basicCheck = validateVideoUpload({
      name: file.name,
      mimeType: file.type,
      size: file.size,
    });
    if (!basicCheck.ok) {
      return NextResponse.json({ error: basicCheck.error }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const check = validateVideoUploadWithBytes({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      buffer,
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const storage = getStorage();
    const stored = await storage.put(safeKey(file.name, check.mime), buffer, check.mime);
    return NextResponse.json({
      url: stored.url,
      mime: check.mime,
      size: file.size,
      driver: storage.driver,
    });
  } catch (error) {
    console.error("[upload/video] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
