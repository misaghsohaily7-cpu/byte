/**
 * BYTE — R3-M: USER DATA MIGRATION SQLite → PostgreSQL (one-shot, idempotent).
 *
 * Owner requirement (non-negotiable): the owner account (email + role +
 * bcrypt password hash) and all favorites/formulas/comments rows move to
 * Postgres with the SAME ids and hashes — login must keep working.
 *
 * Reads from SQLite via the live @prisma/client (pre-flip it still
 * targets the SQLite DATABASE_URL); writes to Postgres via the scratch
 * client (PG_SEED_URL) or the default client (post-flip re-runs).
 * Prints BEFORE/AFTER row counts per table + the owner row proof.
 *
 * Run: PG_SEED_URL='postgresql://…' bun prisma/migrate-users.ts
 */
const scratchPath = "../node_modules/.prisma-pg-seed/client";
let PgCtor: any;
if (process.env.PG_SEED_URL) {
  ({ PrismaClient: PgCtor } = await import(scratchPath));
  console.log("mode: PRE-FLIP scratch client (PG_SEED_URL)");
} else {
  ({ PrismaClient: PgCtor } = await import("@prisma/client"));
  console.log("mode: default client (both sides = Postgres; recovery re-run)");
}
const { PrismaClient: SqlCtor } = await import("@prisma/client");

const src: any = new SqlCtor({ log: [] }); // SQLite — DATABASE_URL
const dst: any = new PgCtor({ log: [] }); // Postgres — PG_SEED_URL / DATABASE_URL

async function counts(client: any, label: string) {
  const row = {
    User: await client.user.count(),
    Favorite: await client.favorite.count(),
    SavedFormula: await client.savedFormula.count(),
    Comment: await client.comment.count(),
  };
  console.log(`--- ${label} ---`);
  for (const [k, v] of Object.entries(row)) console.log(`${k.padEnd(14)} ${v}`);
  return row;
}

async function main() {
  const before = await counts(src, "BEFORE — SOURCE (SQLite)");
  const empty = await counts(dst, "TARGET (Postgres) BEFORE");

  /* users — same id, same bcrypt hash, same role, same timestamps */
  const users = await src.user.findMany();
  for (const u of users) {
    await dst.user.upsert({
      where: { id: u.id },
      update: {
        email: u.email, name: u.name, passwordHash: u.passwordHash,
        role: u.role, createdAt: u.createdAt, updatedAt: u.updatedAt,
      },
      create: {
        id: u.id, email: u.email, name: u.name, passwordHash: u.passwordHash,
        role: u.role, createdAt: u.createdAt, updatedAt: u.updatedAt,
      },
    });
  }

  /* favorites — same id + createdAt (preserve history) */
  const favs = await src.favorite.findMany();
  for (const f of favs) {
    await dst.favorite.upsert({
      where: { id: f.id },
      update: { userId: f.userId, contentType: f.contentType, contentId: f.contentId, createdAt: f.createdAt },
      create: { id: f.id, userId: f.userId, contentType: f.contentType, contentId: f.contentId, createdAt: f.createdAt },
    });
  }

  /* saved formulas — same id/key/ts (BigInt passes through) */
  const formulas = await src.savedFormula.findMany();
  for (const r of formulas) {
    await dst.savedFormula.upsert({
      where: { id: r.id },
      update: {
        userId: r.userId, key: r.key, ts: r.ts, labelsJson: r.labelsJson,
        mode: r.mode, pctsJson: r.pctsJson, anchorJson: r.anchorJson,
        createdAt: r.createdAt,
      },
      create: {
        id: r.id, userId: r.userId, key: r.key, ts: r.ts, labelsJson: r.labelsJson,
        mode: r.mode, pctsJson: r.pctsJson, anchorJson: r.anchorJson,
        createdAt: r.createdAt,
      },
    });
  }

  /* comments — same id + status */
  const comments = await src.comment.findMany();
  for (const c of comments) {
    await dst.comment.upsert({
      where: { id: c.id },
      update: { text: c.text, authorId: c.authorId, contentType: c.contentType, contentId: c.contentId, status: c.status, createdAt: c.createdAt },
      create: { id: c.id, text: c.text, authorId: c.authorId, contentType: c.contentType, contentId: c.contentId, status: c.status, createdAt: c.createdAt },
    });
  }

  const after = await counts(dst, "AFTER — TARGET (Postgres)");

  console.log("--- INTEGRITY: source vs target ---");
  for (const k of Object.keys(before) as (keyof typeof before)[]) {
    const ok = before[k] === after[k];
    console.log(`${k.padEnd(14)} ${before[k]} → ${after[k]}  ${ok ? "OK" : "MISMATCH!"}`);
  }

  /* explicit owner-row proof (hash never printed in full) */
  for (const u of users) {
    const dstUser = await dst.user.findUnique({
      where: { email: u.email },
      include: { _count: { select: { favorites: true, formulas: true, comments: true } } },
    });
    console.log("--- USER ROW PROOF ---");
    console.log(`email        ${u.email}`);
    console.log(`role         ${u.role}`);
    console.log(`hash prefix  ${String(u.passwordHash ?? "").slice(0, 7)}… (len ${String(u.passwordHash ?? "").length})`);
    console.log(`hash matches source: ${dstUser?.passwordHash === u.passwordHash ? "YES" : "NO!"}`);
    console.log(`favorites    ${dstUser?._count.favorites}`);
    console.log(`formulas     ${dstUser?._count.formulas}`);
    console.log(`comments     ${dstUser?._count.comments}`);
  }

  await src.$disconnect();
  await dst.$disconnect();

  if (users.length !== after.User) {
    console.error("MIGRATION MISMATCH — investigate before flipping!");
    process.exit(1);
  }
  console.log("USER MIGRATION COMPLETE");
}

main().catch((err) => {
  console.error("USER MIGRATION FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});

// make this file a module (top-level await in the runner below)
export {};
