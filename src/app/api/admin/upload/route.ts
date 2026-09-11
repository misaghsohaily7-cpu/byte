import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { rateLimit } from "@/lib/rate-limit";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomUUID } from "crypto";

/**
 * POST /api/admin/upload (B6) — minimal dependency-free image upload for
 * the editor primary-image fields. Guarded by requirePanel().
 *
 * Validation: MIME (jpeg/png/webp), size ≤ 5MB, extension (.jpg/.jpeg/
 * .png/.webp). Filename = `${Date.now()}-${randomUUID()}${ext}` — no user
 * input reaches the path, so directory traversal is impossible.
 * H2 — rate limit: 40 uploads / 10 min / user (upload-flood hardening).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | no_file | invalid_type | too_large |
 *   invalid_extension | rate_limited | server_error
 */

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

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
    if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    if (file.size > MAX_SIZE) return NextResponse.json({ error: "too_large" }, { status: 400 });

    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    if (!ALLOWED_EXTS.includes(ext)) return NextResponse.json({ error: "invalid_extension" }, { status: 400 });

    const filename = `${Date.now()}-${randomUUID()}${ext}`;
    const uploadDir = join(process.cwd(), "public", "uploads");
    await mkdir(uploadDir, { recursive: true });

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(join(uploadDir, filename), buffer);

    return NextResponse.json({ url: `/uploads/${filename}` });
  } catch (error) {
    console.error("[upload] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
