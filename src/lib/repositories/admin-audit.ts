import { db } from "@/lib/db";

/** Return only the allowlisted fields intended for the administrator audit viewer. */
export async function listAdminAuditEvents(limit = 50) {
  const rows = await db.adminAuditEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(Math.trunc(limit), 1), 100),
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      beforeJson: true,
      afterJson: true,
      createdAt: true,
      actor: { select: { email: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    actorEmail: row.actor?.email ?? null,
    before: row.beforeJson,
    after: row.afterJson,
    createdAt: row.createdAt.toISOString(),
  }));
}
