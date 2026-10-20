import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import {
  revalidateContent,
  type RevalidateType,
} from "@/lib/revalidate-content";

/**
 * POST /api/admin/revalidate — PUBLISH TRIGGER (R4a).
 *
 * REPLACES the R3-M placeholder (which could only nuke "/" with layout
 * scope and answered 503 until R4). Now the real engine:
 *
 *   staff session (role admin|editor|legacy-staff, LIVE from the DB) OR
 *   `x-revalidate-secret` header matching REVALIDATE_SECRET (script path)
 *     → body { type?: "recipe"|"article"|"product", tags?: string[] }
 *     → full content-surface sweep via revalidateContent()
 *
 * The type/tags fields are audit + forward-compat (R4b editors pass the
 * published entity's kind and affected tag slugs); the sweep itself is
 * full-surface by design — see src/lib/revalidate-content.ts.
 *
 * R4b integration contract: after ANY successful publish-state write,
 * call this server-side (or import revalidateContent directly in the
 * same route handler — the direct import avoids a self-HTTP round-trip).
 *
 * Error contract (JSON): { revalidated: false, reason }
 * with 401 when neither credential path matches.
 */

const VALID_TYPES: RevalidateType[] = ["recipe", "article", "product"];

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const provided = request.headers.get("x-revalidate-secret");
  const secretAuthorized = Boolean(secret) && provided === secret;

  // Use the same live-user, active-account, role, and session-version checks
  // as every other staff API. A database role by itself is not a valid session.
  const staffAuthorized = secretAuthorized ? false : (await requirePanel()).ok;

  if (!staffAuthorized && !secretAuthorized) {
    return NextResponse.json(
      {
        revalidated: false,
        reason:
          "unauthorized (need staff session or matching x-revalidate-secret)",
      },
      { status: 401 },
    );
  }

  let body: {
    type?: string;
    tags?: string[];
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }
  const type: RevalidateType | undefined = VALID_TYPES.includes(
    body.type as RevalidateType,
  )
    ? (body.type as RevalidateType)
    : undefined;

  const touched = revalidateContent({ tags: body.tags });

  return NextResponse.json({
    revalidated: true,
    scope: "content-surface (R4a engine)",
    type: type ?? "all",
    touched,
    triggeredBy: staffAuthorized ? "staff-session" : "secret",
  });
}
