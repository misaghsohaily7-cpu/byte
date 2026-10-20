import { NextResponse } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { requirePanelOrInfluencer } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { getStorage, safeKey } from "@/lib/storage";

/**
 * /api/admin/media (R4c-1) — media library API. Panel gated.
 *
 * GET  ?page= → grid feed (2 queries)
 * POST  multipart upload — IMAGES ONLY (jpg/png/webp), ≤5MB, validated by
 *       MAGIC BYTES (extension lies; bytes don't), dimensions via sharp.
 *       Local adapter (ephemeral — banner disclosed in the UI).
 */

const MAX_SIZE = 5 * 1024 * 1024;

/** Magic-byte sniffing — trust the bytes, never the filename. */
function sniffImage(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function GET(request: Request) {
  const guard = await requirePanelOrInfluencer();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const pageSize = 24;
    // Influencers can use their own uploads while authoring, but the API is
    // also callable directly; never expose the staff-wide media library.
    const where = guard.role === "influencer" ? { createdBy: guard.userId } : undefined;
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
  const guard = await requirePanelOrInfluencer();
  if (!guard.ok) return guard.res;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "too_large", max: MAX_SIZE }, { status: 413 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const mime = sniffImage(buf);
    if (!mime) {
      return NextResponse.json({ error: "unsupported_type" }, { status: 415 });
    }
    // sharp double-validates the decode + gives dimensions for the grid
    const meta = await sharp(buf).metadata();
    const key = safeKey(file.name || "upload");
    const storage = getStorage();
    const stored = await storage.put(key, buf, mime);
    const row = await db.media.create({
      data: {
        key: stored.key,
        url: stored.url,
        filename: (file.name || "upload").slice(0, 200),
        mime,
        size: buf.length,
        width: meta.width ?? null,
        height: meta.height ?? null,
        createdBy: guard.userId,
      },
    });
    return NextResponse.json(
      { ...row, createdAt: row.createdAt.toISOString() },
      { status: 201 },
    );
  } catch (error) {
    console.error("[api/admin/media POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const listQuery = z.object({ page: z.number().int().min(1).optional() });
void listQuery;
