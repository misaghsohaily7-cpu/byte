import bcrypt from "bcryptjs";
import { assertDatabaseWriteTarget } from "../prisma/db-write-safety.mjs";

const target = assertDatabaseWriteTarget();
if (target !== "development") {
  throw new Error("scripts/seed-test-panels.mjs must run against BYTE_DB_TARGET=development.");
}

const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient({
  log: ["error"],
});

const TEST_ACCOUNTS = [
  {
    username: "user",
    password: "user",
    email: "user@test.byte.food",
    name: "کاربر تستی بایت",
    role: "user",
    creatorEnabled: false,
    panelUrl: "/me",
  },
  {
    username: "editor",
    password: "editor",
    email: "editor@test.byte.food",
    name: "ادیتور تستی بایت",
    role: "editor",
    creatorEnabled: false,
    panelUrl: "/admin/editor",
  },
  {
    username: "partner",
    password: "partner",
    email: "partner@test.byte.food",
    name: "همکار تستی بایت",
    role: "user",
    creatorEnabled: false,
    partner: {
      slug: "test-partner-kitchen",
      businessName: "آشپزخانه و تجهیزات تستی بایت",
      bioFa: "فروشگاه و تولیدکننده نمونه برای تست پنل همکار در بایت.",
      bioEn: "Sample partner storefront for verifying BYTE Partner panel.",
    },
    panelUrl: "/partner",
  },
  {
    username: "creator",
    password: "creator",
    email: "creator@test.byte.food",
    name: "خالق محتوای تستی بایت",
    role: "user",
    creatorEnabled: true,
    instagramHandle: "byte_test_creator",
    instagramFollowers: 12000,
    bioFa: "نانوا و خالق دستورهای تست در بایت.",
    bioEn: "Baker & test recipe creator on BYTE.",
    panelUrl: "/admin/creator",
  },
];

async function main() {
  const now = new Date();

  // Safety pre-check: NEVER touch any admin account.
  for (const spec of TEST_ACCOUNTS) {
    const byUsername = await db.user.findUnique({
      where: { username: spec.username },
      select: { id: true, role: true, email: true },
    });
    if (byUsername && byUsername.role === "admin") {
      throw new Error(`Aborted: username "${spec.username}" belongs to an admin account.`);
    }
    const byEmail = await db.user.findUnique({
      where: { email: spec.email },
      select: { id: true, role: true, username: true },
    });
    if (byEmail && byEmail.role === "admin") {
      throw new Error(`Aborted: email "${spec.email}" belongs to an admin account.`);
    }
  }

  const verticalRows = await db.vertical.findMany({
    where: { id: { in: ["bakery", "coffee"] } },
    select: { id: true },
  });

  const results = [];

  for (const spec of TEST_ACCOUNTS) {
    const passwordHash = bcrypt.hashSync(spec.password, 10);
    const existing =
      (await db.user.findUnique({ where: { username: spec.username } })) ??
      (await db.user.findUnique({ where: { email: spec.email } }));

    const baseData = {
      email: spec.email,
      username: spec.username,
      name: spec.name,
      role: spec.role,
      passwordHash,
      isActive: true,
      emailVerifiedAt: now,
      creatorEnabled: spec.creatorEnabled,
      ...(spec.instagramHandle ? { instagramHandle: spec.instagramHandle } : {}),
      ...(spec.instagramFollowers ? { instagramFollowers: spec.instagramFollowers } : {}),
      ...(spec.bioFa ? { bioFa: spec.bioFa } : {}),
      ...(spec.bioEn ? { bioEn: spec.bioEn } : {}),
    };

    const userRow = existing
      ? await db.user.update({
          where: { id: existing.id },
          data: {
            ...baseData,
            sessionVersion: { increment: 1 },
          },
          select: { id: true, username: true, role: true, passwordHash: true },
        })
      : await db.user.create({
          data: baseData,
          select: { id: true, username: true, role: true, passwordHash: true },
        });

    if (!userRow.passwordHash || !bcrypt.compareSync(spec.password, userRow.passwordHash)) {
      throw new Error(`Password hash verification failed for ${spec.username}`);
    }

    if (spec.partner) {
      await db.partner.upsert({
        where: { userId: userRow.id },
        create: {
          userId: userRow.id,
          slug: spec.partner.slug,
          businessName: spec.partner.businessName,
          bioFa: spec.partner.bioFa,
          bioEn: spec.partner.bioEn,
          status: "approved",
          isTrusted: true,
          statusChangedAt: now,
          ...(verticalRows.length > 0
            ? { verticals: { connect: verticalRows.map((v) => ({ id: v.id })) } }
            : {}),
        },
        update: {
          slug: spec.partner.slug,
          businessName: spec.partner.businessName,
          bioFa: spec.partner.bioFa,
          bioEn: spec.partner.bioEn,
          status: "approved",
          isTrusted: true,
          statusChangedAt: now,
        },
      });
    }

    results.push({
      username: spec.username,
      email: spec.email,
      role: userRow.role,
      panelUrl: spec.panelUrl,
    });
  }

  console.log("Dev test accounts ready:");
  for (const r of results) {
    console.log(`- ${r.username} (${r.email}) -> role=${r.role}, panel=${r.panelUrl}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
