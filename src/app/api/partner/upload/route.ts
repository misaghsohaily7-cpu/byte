import { NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomUUID } from "crypto";
import { requireSessionUser } from "@/lib/partner-guard";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";

/**
 * POST /api/partner/upload (PHASE 3A) — partner logo upload.
 * Same validation contract as /api/admin/upload (MIME jpeg/png/webp,
 * ≤ 5MB, extension whitelist, server-generated filename → no traversal).
 * Guard: requireSessionUser. Access: applicants (no Partner yet, they need
 * it for the apply form) and existing partners of ANY status — the file
 * lands in public/partners/ and is inert until referenced by an approved row.
 * H2 — rate limit: 20 uploads / 10 min / user (upload-flood hardening).
 */

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

export async function POST(request: Request) {
  const guard = await requireSessionUser();
  if (!guard.ok) return guard.res;

  if (!rateLimit(`p-upload:${guard.userId}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const partner = await db.partner.findUnique({ where: { userId: guard.userId }, select: { id: true } });
    // applicants may upload a logo for the apply form; partners may rebrand
    void partner;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) return NextResponse.json({ error: "no_file" }, { status: 400 });
    if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    if (file.size > MAX_SIZE) return NextResponse.json({ error: "too_large" }, { status: 400 });

    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    if (!ALLOWED_EXTS.includes(ext)) return NextResponse.json({ error: "invalid_extension" }, { status: 400 });

    const filename = `${Date.now()}-${randomUUID()}${ext}`;
    const uploadDir = join(process.cwd(), "public", "partners");
    await mkdir(uploadDir, { recursive: true });

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(join(uploadDir, filename), buffer);

    return NextResponse.json({ url: `/partners/${filename}` });
  } catch (error) {
    console.error("[partner/upload] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
