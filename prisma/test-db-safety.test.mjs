import assert from "node:assert/strict";
import test from "node:test";
import { assertTestDatabaseEnvironment, parseTestDatabaseUrl } from "./test-db-safety.mjs";

const config = {
  NEON_DEV_DATABASE_URL: "postgresql://owner:dev-secret@ep-dev-pooler.region.neon.tech/neondb?sslmode=require",
  NEON_DEV_DIRECT_URL: "postgresql://owner:dev-secret@ep-dev.region.neon.tech/neondb?sslmode=require",
  NEON_TEST_DATABASE_URL: "postgresql://owner:test-secret@ep-test-pooler.region.neon.tech/neondb?sslmode=require",
  NEON_TEST_DIRECT_URL: "postgresql://owner:test-secret@ep-test.region.neon.tech/neondb?sslmode=require",
};
const pooled = "postgresql://owner:test-secret@ep-test-pooler.region.neon.tech/byte_test?sslmode=require";
const direct = "postgresql://owner:test-secret@ep-test.region.neon.tech/byte_test?sslmode=require";

test("accepts only the isolated byte_test database in the allowlisted Neon test project", () => {
  assert.equal(parseTestDatabaseUrl(pooled, config).pathname, "/byte_test");
  assert.equal(assertTestDatabaseEnvironment({ BYTE_TEST_DATABASE_URL: pooled, BYTE_TEST_DIRECT_URL: direct }, config).pathname, "/byte_test");
});

test("refuses absent URLs instead of falling back to the application database", () => {
  assert.throws(() => parseTestDatabaseUrl(undefined, config), /required|valid/);
});

test("refuses dev, production-like, wrong host, DB, role, or non-TLS targets", () => {
  for (const url of [
    "postgresql://owner:dev-secret@ep-dev-pooler.region.neon.tech/byte_test?sslmode=require",
    "postgresql://owner:test-secret@ep-test-pooler.region.neon.tech/neondb?sslmode=require",
    "postgresql://other:test-secret@ep-test-pooler.region.neon.tech/byte_test?sslmode=require",
    "postgresql://owner:test-secret@other.region.neon.tech/byte_test?sslmode=require",
    "postgresql://owner:test-secret@ep-test-pooler.region.neon.tech/byte_test",
    "postgresql://owner:test-secret@127.0.0.1:5433/byte_test?sslmode=require",
  ]) assert.throws(() => parseTestDatabaseUrl(url, config));
});

test("requires pooled and direct URLs to resolve to the same isolated database", () => {
  assert.throws(() => assertTestDatabaseEnvironment({
    BYTE_TEST_DATABASE_URL: pooled,
    BYTE_TEST_DIRECT_URL: "postgresql://owner:other-secret@ep-test.region.neon.tech/byte_test?sslmode=require",
  }, config), /allowlisted|same isolated/);
});

test("refuses when Neon development and test project endpoints are not distinct", () => {
  const sameProject = { ...config, NEON_TEST_DATABASE_URL: config.NEON_DEV_DATABASE_URL, NEON_TEST_DIRECT_URL: config.NEON_DEV_DIRECT_URL };
  assert.throws(() => parseTestDatabaseUrl(pooled, sameProject), /separate/);
});
