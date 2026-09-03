/**
 * QA bootstrap (R5b Phase 4 VERIFY) — User TABLE ONLY, same disclosed
 * pattern as R5a item 4 (create → use → delete → audit). Idempotent
 * upsert by email. Passwords hashed with the SAME mechanism as the
 * public register API (bcryptjs, 10 rounds) so the real NextAuth
 * credentials flow works — no auth bypass anywhere.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const ACCOUNTS = [
  { email: "qa-club-admin@byte.test", name: "QA Club Admin", role: "admin" },
  { email: "qa-club-user@byte.test", name: "QA Club User", role: "user" },
];
const PASSWORD = "QaClub!2026x";

for (const account of ACCOUNTS) {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const user = await db.user.upsert({
    where: { email: account.email },
    update: { role: account.role, name: account.name, sessionVersion: { increment: 1 } },
    create: { email: account.email, name: account.name, role: account.role, passwordHash },
    select: { id: true, email: true, role: true },
  });
  console.log(JSON.stringify(user));
}

await db.$disconnect();
