const target = process.env.BYTE_DB_TARGET;
let database;
try {
  database = new URL(process.env.DATABASE_URL ?? "");
} catch {
  database = null;
}

const isIsolatedTestDatabase =
  target === "test" &&
  database?.hostname === "127.0.0.1" &&
  database.port === "5433" &&
  database.pathname === "/byte_test";

if (!isIsolatedTestDatabase) {
  throw new Error(
    "Vitest is blocked unless it is launched by `pnpm test` against the isolated byte_test database.",
  );
}
