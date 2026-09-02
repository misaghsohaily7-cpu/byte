import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  createUserAdmin,
  getUserRole,
  isAdminRole,
  isAssignableRole,
  listUsers,
} from "@/lib/repositories/users";

/**
 * /api/admin/users — USER MANAGEMENT API (R4a). ADMIN-ONLY.
 *
 * GET  ?q=<term> → { users: AdminUserRow[] }   (searchable table feed)
 * POST { name, email, password, role } → 201 { user }
 *
 * Security: session identity + LIVE role from the repository (the JWT role
 * can go stale after role edits — the DB row is the source of truth).
 * 2 DB queries per request (role check + operation) — well inside the ≤3
 * per-render budget (these are API calls, not renders).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | email_taken | server_error
 */

async function requireAdmin(): Promise<{ ok: true } | { ok: false; res: NextResponse }> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return {
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  const role = await getUserRole(userId);
  if (!isAdminRole(role)) {
    return {
      ok: false,
      res: NextResponse.json({ error: "forbidden" }, { status: 403 }),
    };
  }
  return { ok: true };
}

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const q = new URL(request.url).searchParams.get("q") ?? undefined;
    const users = await listUsers(q);
    return NextResponse.json({ users });
  } catch (error) {
    console.error("[api/admin/users GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(40),
  email: z.string().email(),
  password: z.string().min(8).max(72),
  role: z.string(),
});

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success || !isAssignableRole(parsed.data.role)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  // same clipboard hygiene as /api/admin/setup
  const password = parsed.data.password.trim();
  if (password.length < 8) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const user = await createUserAdmin({
      email: parsed.data.email.trim().toLowerCase(),
      name: parsed.data.name.trim(),
      password,
      role: parsed.data.role,
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "email_taken" }, { status: 409 });
    }
    console.error("[api/admin/users POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
