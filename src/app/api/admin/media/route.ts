import { NextResponse } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { getStorage, safeKey } from "@/lib/storage";
import { validateUploadWithBytes, MAX_UPLOAD_SIZE } from "@/lib/upload/validate";
import { rateLimitAsync } from "@/lib/rate-limit";
import { bufferRequestBodyBounded, hasMultipartBoundary } from "@/lib/request-security";

/**
 * /api/admin/media (R4c-1) — media library API. Panel gated.
 *
 * GET  ?page= → grid feed (2 queries)
 * POST  multipart upload — IMAGES ONLY (jpg/png/webp), ≤5MB, validated by
 *       MAGIC BYTES (extension lies; bytes don't), dimensions via sharp.
 *       Local adapter (ephemeral — banner disclosed in the UI).
 */

const MAX_SIZE = MAX_UPLOAD_SIZE;
const MAX_MULTIPART_BODY = MAX_SIZE + 128 * 1024;

export async function GET(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const requestedPageSize = Number(url.searchParams.get("pageSize") ?? 10);
    const pageSize = [10, 20, 50].includes(requestedPageSize) ? requestedPageSize : 10;
    // Influencers can use their own uploads while authoring, but the API is
    // also callable directly; never expose the staff-wide media library.
    const where = guard.creatorOnly ? { createdBy: guard.userId } : undefined;
    const [rows, total] = await Promise.all([
      db.media.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.media.count({ where }),
    ]);
    return NextResponse.json({
      items: rows.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      driver: process.env.MEDIA_DRIVER ?? "local",
    });
  } catch (error) {
    console.error("[api/admin/media GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!(await rateLimitAsync(`a-upload:${guard.userId}`, 40, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  if (!hasMultipartBoundary(request.headers.get("content-type"))) {
    return NextResponse.json({ error: "invalid_type" }, { status: 415 });
  }
  const bounded = await bufferRequestBodyBounded(request, MAX_MULTIPART_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });

  let orphanedUpload: { storage: ReturnType<typeof getStorage>; key: string } | undefined;
  try {
    let form: FormData;
    try {
      form = await bounded.request.formData();
    } catch {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "too_large", max: MAX_SIZE }, { status: 413 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const validation = validateUploadWithBytes({
      name: file.name,
      mimeType: file.type,
      size: file.size,
      buffer: buf,
    });
    if (!validation.ok) {
      const error = validation.error === "invalid_type" || validation.error === "magic_mismatch"
        ? "unsupported_type"
        : validation.error;
      const status = error === "unsupported_type" ? 415 : error === "too_large" ? 413 : 400;
      return NextResponse.json({ error }, { status });
    }
    // sharp double-validates the decode + gives dimensions for the grid
    const meta = await sharp(buf).metadata();
    const key = safeKey(file.name || "upload", validation.mime);
    const storage = getStorage();
    const stored = await storage.put(key, buf, validation.mime);
    orphanedUpload = { storage, key: stored.key };
    const row = await db.media.create({
      data: {
        key: stored.key,
        url: stored.url,
        filename: (file.name || "upload").slice(0, 200),
        mime: validation.mime,
        size: buf.length,
        width: meta.width ?? null,
        height: meta.height ?? null,
        createdBy: guard.userId,
      },
    });
    orphanedUpload = undefined;
    return NextResponse.json(
      { ...row, createdAt: row.createdAt.toISOString() },
      { status: 201 },
    );
  } catch (error) {
    if (orphanedUpload) {
      await orphanedUpload.storage.delete(orphanedUpload.key).catch((cleanupError) => {
        console.error("[api/admin/media POST cleanup]", cleanupError);
      });
    }
    console.error("[api/admin/media POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const listQuery = z.object({ page: z.number().int().min(1).optional() });
void listQuery;
