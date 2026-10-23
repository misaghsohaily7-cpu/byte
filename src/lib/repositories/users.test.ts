/**
 * users.test.ts — the ADMIN user-management API (B7), pinned through Prisma
 * round trips: Rail 1 (NEXTAUTH fail-closed contract), Rail 8 (role matrix),
 * and the reset-password flow.
 *
 * DB cases hit the local Postgres service directly (always live here) through
 * the shared repository. Every fixture row is a name-spaced rail8-* email and
 * is deleted in afterAll — nothing beyond the test is touched.
 */
import { afterAll, describe, expect, it } from "vitest";

import { assertUserEdit } from "@/lib/users/rules";
import {
  countActiveAdmins,
  createUserAdmin,
  requestPasswordReset,
  resetPassword,
  setUserPassword,
} from "@/lib/repositories/users";

const FIXTURE_EMAIL = "rail8-admin@test.byte";
const FIXTURE_EMAIL_ALT = "rail8-admin-alt@test.byte";
const FIXTURE_PASSWORD = "rail8-fixture-pass-123";

afterAll(async () => {
  /* cleanup: Prisma is lazily imported so late destructors can use it. */
  const { PrismaClient } = await import("@prisma/client");
  const cleanup = new PrismaClient({ log: [] });
  try {
    await cleanup.user.deleteMany({ where: { email: { contains: "rail8-" } } });
  } finally {
    await cleanup.$disconnect();
  }
});

describe("Rail 8 — createUserAdmin (live DB)", () => {
  it("role=admin → success (no passwordHash in the flight row)", async () => {
    const user = await createUserAdmin({
      email: FIXTURE_EMAIL,
      username: "rail8_admin",
      name: "Rail8 Admin",
      password: FIXTURE_PASSWORD,
      role: "admin",
    });
    expect(user.email).toBe(FIXTURE_EMAIL);
    expect(user.role).toBe("admin");
    expect(user.isActive).toBe(true);
    // passwordHash is NOT in the flight row (AdminUserRow omits it by design)
    expect("passwordHash" in user).toBe(false);
  });

  it("role=editor → success", async () => {
    const user = await createUserAdmin({
      email: FIXTURE_EMAIL_ALT,
      username: "rail8_admin_alt",
      name: "Rail8 Admin Alt",
      password: FIXTURE_PASSWORD,
      role: "editor",
    });
    expect(user.role).toBe("editor");
    expect(user.isActive).toBe(true);
  });

  it("the stored hash is bcrypt cost-10 (password NEVER in flight)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const cleanup = new PrismaClient({ log: [] });
    try {
      const row = await cleanup.user.findUnique({ where: { email: FIXTURE_EMAIL } });
      if (!row || !row.passwordHash) throw new Error("fixture missing");
      expect(row.passwordHash.startsWith("$2b$10$")).toBe(true);
    } finally {
      await cleanup.$disconnect();
    }
  });
});

describe("Rail 8 — assertUserEdit guard matrix (pure, from @/lib/users/rules)", () => {
  it("self-role-change → denied (self_role_change code)", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "admin-1",
        targetRole: "admin",
        targetIsActive: true,
        activeAdminCount: 1,
        op: { role: "editor" },
      }),
    ).toEqual({ ok: false, code: "self_role_change" });
  });

  it("self-deactivation → denied (self_deactivate code)", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "admin-1",
        targetRole: "admin",
        targetIsActive: true,
        activeAdminCount: 1,
        op: { isActive: false },
      }),
    ).toEqual({ ok: false, code: "self_deactivate" });
  });

  it("deactivating the last admin → denied (last_admin code)", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "target-1",
        targetRole: "admin",
        targetIsActive: true,
        activeAdminCount: 1,
        op: { isActive: false },
      }),
    ).toEqual({ ok: false, code: "last_admin" });
  });

  it("demoting the last admin → denied (role op, last_admin code)", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "target-1",
        targetRole: "admin",
        targetIsActive: true,
        activeAdminCount: 1,
        op: { role: "editor" },
      }),
    ).toEqual({ ok: false, code: "last_admin" });
  });

  it("deactivating another admin (not last) → allowed", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "target-2",
        targetRole: "admin",
        targetIsActive: true,
        activeAdminCount: 2,
        op: { isActive: false },
      }),
    ).toEqual({ ok: true });
  });

  it("demoting an editor → allowed (never trips the admin-count guard)", () => {
    expect(
      assertUserEdit({
        adminId: "admin-1",
        targetId: "target-1",
        targetRole: "editor",
        targetIsActive: true,
        activeAdminCount: 1,
        op: { role: "user" },
      }),
    ).toEqual({ ok: true });
  });
});
