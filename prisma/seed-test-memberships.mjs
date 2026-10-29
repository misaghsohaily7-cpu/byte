import { PrismaClient } from "@prisma/client";
import { assertTestDatabaseReady } from "./test-db-safety.mjs";

const { databaseUrl } = assertTestDatabaseReady();
const url = databaseUrl.toString();
const db = new PrismaClient({ datasources: { db: { url } }, log: ["error"] });
const day = 24 * 60 * 60 * 1000;
const now = Date.now();
const cases = [
  { email: "user1@test.byte", plan: "club-monthly", status: "active", start: now - day, end: now + 29 * day },
  { email: "user2@test.byte", plan: "pro-monthly", status: "active", start: now - day, end: now + 29 * day },
  { email: "user3@test.byte", plan: "club-monthly", status: "expired", start: now - 60 * day, end: now - 30 * day },
  { email: "user4@test.byte", plan: "pro-monthly", status: "scheduled", start: now + 30 * day, end: now + 60 * day },
];

try {
  for (const item of cases) {
    const [user, plan] = await Promise.all([
      db.user.findUnique({ where: { email: item.email }, select: { id: true } }),
      db.membershipPlan.findUnique({ where: { slug: item.plan }, select: { id: true } }),
    ]);
    if (!user || !plan) throw new Error("Expected synthetic test user or membership plan is missing.");
    const data = { planId: plan.id, status: item.status, source: "manual", startedAt: new Date(item.start), expiresAt: new Date(item.end) };
    const existing = await db.subscription.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (existing) await db.subscription.update({ where: { id: existing.id }, data });
    else await db.subscription.create({ data: { userId: user.id, ...data } });
    console.log(`${item.email}: ${item.plan} / ${item.status}`);
  }
} finally {
  await db.$disconnect();
}
