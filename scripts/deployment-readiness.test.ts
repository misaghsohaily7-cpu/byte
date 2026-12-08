import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  evaluateDeploymentReadiness,
  formatDeploymentReadinessReport,
  resolveExitCode,
} from "./deployment-readiness.mjs";

const tempDirs: string[] = [];

function createWorkspaceFixture(options: {
  withMigrations?: boolean;
  withReleaseBuild?: boolean;
  missingRoutes?: string[];
  withDotEnvSecret?: string;
} = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "byte-readiness-"));
  tempDirs.push(root);

  if (options.withMigrations !== false) {
    fs.mkdirSync(path.join(root, "prisma", "migrations", "20260101_init"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "prisma", "migrations", "20260101_init", "migration.sql"),
      "-- init\n",
    );
  }

  if (options.withReleaseBuild !== false) {
    fs.mkdirSync(path.join(root, ".next-release"), { recursive: true });
    fs.writeFileSync(path.join(root, ".next-release", "BUILD_ID"), "build-123");
    fs.writeFileSync(path.join(root, ".next-release", "routes-manifest.json"), "{}");
  }

  const routes = [
    "src/app/api/health/route.ts",
    "src/app/api/health/live/route.ts",
    "src/app/robots.ts",
    "src/app/sitemap.ts",
  ];
  const skip = new Set(options.missingRoutes ?? []);
  for (const rel of routes) {
    if (skip.has(rel)) continue;
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, "export {};\n");
  }

  if (options.withDotEnvSecret) {
    fs.writeFileSync(
      path.join(root, ".env"),
      `DATABASE_URL="postgresql://user:${options.withDotEnvSecret}@host/db"\nNEXTAUTH_SECRET="${options.withDotEnvSecret}"\n`,
    );
  }

  return root;
}

function buildCleanProductionEnv(): Record<string, string> {
  return {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://neondb_owner:db-secret-token-xyz@ep-pooler.neon.tech/neondb?sslmode=require",
    DIRECT_URL: "postgresql://neondb_owner:direct-secret-token-xyz@ep-direct.neon.tech/neondb?sslmode=require",
    NEXTAUTH_SECRET: "nextauth-super-secret-value-at-least-32-chars-long",
    NEXTAUTH_URL: "https://byte.food",
    NEXT_PUBLIC_SITE_URL: "https://byte.food",
    ANALYTICS_SALT: "analytics-salt-super-secret-value-32-chars-minimum",
    PAYMENT_PROVIDER: "zarinpal",
    ZARINPAL_MERCHANT_ID: "zarinpal-merchant-secret-0000-1111",
    ZARINPAL_SANDBOX: "false",
    UPSTASH_REDIS_REST_URL: "https://redis-secret-host.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "upstash-redis-secret-token-9999",
    MEDIA_DRIVER: "s3",
    S3_BUCKET: "byte-prod-media",
    S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
    S3_PUBLIC_BASE_URL: "https://cdn.byte.food",
    S3_ACCESS_KEY_ID: "s3-access-key-secret-abc",
    S3_SECRET_ACCESS_KEY: "s3-secret-key-xyz-987654",
    SMS_API_KEY: "kavenegar-sms-secret-key-456",
    BYTE_EMAIL_TRANSPORT: "resend",
    RESEND_API_KEY: "re_secret_resend_api_key_789",
    BYTE_RECONCILE_SECRET: "reconcile-cron-secret-value",
    BYTE_INVENTORY_SECRET: "inventory-cron-secret-value",
    BYTE_MEMBERSHIP_REMINDER_SECRET: "reminder-cron-secret-value",
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("deployment readiness preflight", () => {
  it("passes cleanly with zero warnings or failures on a fully configured production workspace", () => {
    const rootDir = createWorkspaceFixture();
    const report = evaluateDeploymentReadiness({
      env: buildCleanProductionEnv(),
      rootDir,
    });

    expect(report.ok).toBe(true);
    expect(report.strictOk).toBe(true);
    expect(report.summary.fail).toBe(0);
    expect(report.summary.warn).toBe(0);
    expect(report.summary.pass).toBe(report.summary.total);
    expect(resolveExitCode(report)).toBe(0);
    expect(resolveExitCode(report, { strict: true })).toBe(0);
  });

  it("fails when required production env variables or critical workspace artifacts are missing", () => {
    const rootDir = createWorkspaceFixture({
      withMigrations: false,
      withReleaseBuild: false,
      missingRoutes: ["src/app/api/health/route.ts"],
    });

    const report = evaluateDeploymentReadiness({
      env: { NODE_ENV: "production" },
      rootDir,
    });

    expect(report.ok).toBe(false);
    expect(report.strictOk).toBe(false);
    expect(resolveExitCode(report)).toBe(1);

    const byId = new Map(report.checks.map((c) => [c.id, c]));
    expect(byId.get("env.database_url")?.status).toBe("FAIL");
    expect(byId.get("env.nextauth_secret")?.status).toBe("FAIL");
    expect(byId.get("env.nextauth_url")?.status).toBe("FAIL");
    expect(byId.get("env.analytics_salt")?.status).toBe("FAIL");
    expect(byId.get("artifacts.prisma_migrations")?.status).toBe("FAIL");
    expect(byId.get("artifacts.next_release")?.status).toBe("WARN");
    expect(byId.get("artifacts.critical_routes")?.status).toBe("FAIL");
  });

  it("returns exit code 0 normally when only warnings exist, and exit code 1 under --strict", () => {
    const rootDir = createWorkspaceFixture({ withReleaseBuild: false });
    const env = buildCleanProductionEnv();
    delete env.UPSTASH_REDIS_REST_URL;
    delete env.UPSTASH_REDIS_REST_TOKEN;
    env.ADMIN_BOOTSTRAP_TOKEN = "temporary-bootstrap-secret-value";

    const report = evaluateDeploymentReadiness({ env, rootDir });
    expect(report.ok).toBe(true);
    expect(report.strictOk).toBe(false);
    expect(report.summary.fail).toBe(0);
    expect(report.summary.warn).toBeGreaterThanOrEqual(3);
    expect(resolveExitCode(report, { strict: false })).toBe(0);
    expect(resolveExitCode(report, { strict: true })).toBe(1);
  });

  it("never leaks any secret values in check payloads or formatted report output", () => {
    const rootDir = createWorkspaceFixture({
      withDotEnvSecret: "DOTENV_DISK_SECRET_DO_NOT_READ_999",
    });
    const env = buildCleanProductionEnv();
    env.ADMIN_BOOTSTRAP_TOKEN = "BOOTSTRAP_SECRET_LEAK_GUARD_123";
    // Also inject intentionally invalid/short secret values to ensure error messages never echo them
    const badEnv = {
      ...env,
      DATABASE_URL: "mysql://user:INVALID_DB_SECRET_LEAK_456@badhost/db",
      NEXTAUTH_SECRET: "SHORT_SECRET_LEAK_789",
      NEXTAUTH_URL: "not-a-url-SECRET_LEAK_000",
    };

    const sensitiveValues = [
      ...Object.values(env),
      "DOTENV_DISK_SECRET_DO_NOT_READ_999",
      "BOOTSTRAP_SECRET_LEAK_GUARD_123",
      "INVALID_DB_SECRET_LEAK_456",
      "SHORT_SECRET_LEAK_789",
      "SECRET_LEAK_000",
    ].filter((v) => v.length >= 12);

    const cleanReport = evaluateDeploymentReadiness({ env, rootDir });
    const badReport = evaluateDeploymentReadiness({ env: badEnv, rootDir });

    const serialized = [
      formatDeploymentReadinessReport(cleanReport),
      JSON.stringify(cleanReport),
      formatDeploymentReadinessReport(badReport),
      JSON.stringify(badReport),
    ].join("\n");

    for (const secret of sensitiveValues) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("never reads .env files from disk even when process env is empty", () => {
    const rootDir = createWorkspaceFixture({
      withDotEnvSecret: "DISK_ENV_SECRET_MUST_BE_IGNORED_1234567890",
    });

    const report = evaluateDeploymentReadiness({ env: {}, rootDir });
    const byId = new Map(report.checks.map((c) => [c.id, c]));

    expect(byId.get("env.database_url")?.status).toBe("FAIL");
    expect(byId.get("env.nextauth_secret")?.status).toBe("FAIL");
    expect(formatDeploymentReadinessReport(report)).not.toContain(
      "DISK_ENV_SECRET_MUST_BE_IGNORED",
    );
  });

  it("recognizes Zibal payment provider and REDIS_REST_URL alias", () => {
    const rootDir = createWorkspaceFixture();
    const env = buildCleanProductionEnv();
    env.PAYMENT_PROVIDER = "zibal";
    delete env.ZARINPAL_MERCHANT_ID;
    env.ZIBAL_MERCHANT = "zibal-merchant-live-secret";
    env.ZIBAL_SANDBOX = "false";
    delete env.UPSTASH_REDIS_REST_URL;
    delete env.UPSTASH_REDIS_REST_TOKEN;
    env.REDIS_REST_URL = "https://redis-alias.example.com";
    env.REDIS_REST_TOKEN = "redis-alias-secret-token";

    const report = evaluateDeploymentReadiness({ env, rootDir });
    expect(report.ok).toBe(true);
    expect(report.strictOk).toBe(true);
  });
});
