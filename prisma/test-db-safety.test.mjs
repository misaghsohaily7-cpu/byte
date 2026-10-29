import assert from "node:assert/strict";
import test from "node:test";
import { assertTestDatabaseEnvironment, parseTestDatabaseUrl } from "./test-db-safety.mjs";

const valid = "postgresql://byte_test:synthetic-test-password@127.0.0.1:5433/byte_test?schema=public";

test("accepts only the isolated local BYTE test database identity", () => {
  assert.equal(parseTestDatabaseUrl(valid).pathname, "/byte_test");
  assert.equal(assertTestDatabaseEnvironment({ BYTE_TEST_DATABASE_URL: valid }).username, "byte_test");
});

test("refuses absent URLs instead of falling back to the application database", () => {
  assert.throws(() => parseTestDatabaseUrl(undefined), /required/);
});

test("refuses the primary local database and any wrong port, DB, role, or remote host", () => {
  for (const url of [
    "postgresql://byte_test:p@127.0.0.1:5432/byte",
    "postgresql://byte_test:p@127.0.0.1:5433/byte",
    "postgresql://other:p@127.0.0.1:5433/byte_test",
    "postgresql://byte_test:p@db.example.invalid:5433/byte_test",
  ]) assert.throws(() => parseTestDatabaseUrl(url), /must be byte_test/);
});

test("requires direct and pooled test URLs to resolve to the exact same test target", () => {
  assert.throws(() => assertTestDatabaseEnvironment({
    BYTE_TEST_DATABASE_URL: valid,
    BYTE_TEST_DIRECT_URL: "postgresql://byte_test:another-synthetic-password@127.0.0.1:5433/byte_test?schema=public",
  }), /must match/);
});
