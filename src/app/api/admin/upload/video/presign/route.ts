import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getStorage, safeKey } from "@/lib/storage";
import {
  MAX_DIRECT_VIDEO_UPLOAD_SIZE,
  MAX_VIDEO_UPLOAD_SIZE,
  validateVideoUpload,
} from "@/lib/upload/validate-video";

const requestSchema = z.object({
  name: z.string().trim().min(1).max(260),
  mimeType: z.string().trim().min(1).max(120),
  size: z.number().finite().positive(),
});

/**
 * POST /api/admin/upload/video/presign — negotiates the optimal video upload path:
 *  - When MEDIA_DRIVER=s3: returns a short-lived SigV4 presigned PUT URL (up to 250 MB)
 *    so the browser uploads directly to S3/R2/ArvanCloud bypassing Next.js body limits.
 *  - When MEDIA_DRIVER=local: validates and directs the client to POST /api/admin/upload/video (up to 50 MB).
 */
export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;

  if (!(await rateLimitAsync(`a-video-presign:${guard.userId}`, 20, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const storage = getStorage();
    if (storage.driver === "s3" && storage.presignPut) {
      const check = validateVideoUpload(parsed.data, MAX_DIRECT_VIDEO_UPLOAD_SIZE);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      const key = safeKey(parsed.data.name, check.mime);
      const presigned = storage.presignPut(key, check.mime, 600);
      return NextResponse.json({
        mode: "presigned" as const,
        maxBytes: MAX_DIRECT_VIDEO_UPLOAD_SIZE,
        ...presigned,
      });
    }

    const localCheck = validateVideoUpload(parsed.data, MAX_VIDEO_UPLOAD_SIZE);
    if (!localCheck.ok) {
      return NextResponse.json({ error: localCheck.error }, { status: 400 });
    }
    return NextResponse.json({
      mode: "direct" as const,
      uploadEndpoint: "/api/admin/upload/video",
      maxBytes: MAX_VIDEO_UPLOAD_SIZE,
    });
  } catch (error) {
    console.error("[upload/video/presign] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
