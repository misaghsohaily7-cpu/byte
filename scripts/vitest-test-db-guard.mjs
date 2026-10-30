import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";

if (process.env.BYTE_DB_TARGET !== "test") {
  throw new Error("Vitest is blocked unless it is launched by `pnpm test` against the dedicated Neon byte_test database.");
}
assertTestDatabaseReady(process.env);
