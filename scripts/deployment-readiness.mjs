#!/usr/bin/env node
/**
 * BYTE Deployment Readiness Preflight Check (zero external dependencies).
 *
 * SECURITY INVARIANTS:
 * - NEVER reads `.env*` files from disk — inspects `env` (default `process.env`) only.
 * - NEVER prints or returns any environment variable values — only key presence/format status.
 *
 * Usage:
 *   node scripts/deployment-readiness.mjs
 *   node scripts/deployment-readiness.mjs --strict
 *   node scripts/deployment-readiness.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * @typedef {"PASS" | "WARN" | "FAIL"} CheckStatus
 * @typedef {"env" | "integrations" | "artifacts"} CheckCategory
 *
 * @typedef {{
 *   id: string;
 *   category: CheckCategory;
 *   label: string;
 *   status: CheckStatus;
 *   state: string;
 *   detail: string;
 * }} ReadinessCheck
 *
 * @typedef {{
 *   ok: boolean;
 *   strictOk: boolean;
 *   summary: { pass: number; warn: number; fail: number; total: number };
 *   checks: ReadinessCheck[];
 * }} ReadinessReport
 */

const CRITICAL_ROUTE_FILES = [
  "src/app/api/health/route.ts",
  "src/app/api/health/live/route.ts",
  "src/app/robots.ts",
  "src/app/sitemap.ts",
];

/**
 * @param {Record<string, string | undefined>} env
 * @param {string} key
 * @returns {string}
 */
function readTrimmed(env, key) {
  const raw = env[key];
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * @param {string} value
 * @param {string[]} allowedProtocols
 * @returns {{ valid: boolean; protocol: string | null }}
 */
function inspectUrl(value, allowedProtocols) {
  try {
    const parsed = new URL(value);
    return {
      valid: allowedProtocols.includes(parsed.protocol),
      protocol: parsed.protocol,
    };
  } catch {
    return { valid: false, protocol: null };
  }
}

/**
 * @param {string} targetPath
 * @returns {boolean}
 */
function pathExists(targetPath) {
  try {
    fs.accessSync(targetPath, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} dirPath
 * @returns {number}
 */
function countMigrationDirectories(dirPath) {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).length;
  } catch {
    return -1;
  }
}

/**
 * Evaluate production deployment readiness purely from provided `env` and `rootDir`.
 * Never reads `.env*` files and never emits any environment variable values.
 *
 * @param {{ env?: Record<string, string | undefined>; rootDir?: string }} [options]
 * @returns {ReadinessReport}
 */
export function evaluateDeploymentReadiness(options = {}) {
  const env = options.env ?? process.env;
  const rootDir = options.rootDir ?? process.cwd();

  /** @type {ReadinessCheck[]} */
  const checks = [];

  /**
   * @param {ReadinessCheck} check
   */
  const push = (check) => checks.push(check);

  // 1. Core database URLs
  const databaseUrl = readTrimmed(env, "DATABASE_URL");
  if (!databaseUrl) {
    push({
      id: "env.database_url",
      category: "env",
      label: "DATABASE_URL",
      status: "FAIL",
      state: "MISSING",
      detail: "Required PostgreSQL connection string is not set",
    });
  } else {
    const urlInfo = inspectUrl(databaseUrl, ["postgres:", "postgresql:"]);
    push({
      id: "env.database_url",
      category: "env",
      label: "DATABASE_URL",
      status: urlInfo.valid ? "PASS" : "FAIL",
      state: urlInfo.valid ? "SET" : "INVALID",
      detail: urlInfo.valid
        ? "Valid PostgreSQL URL format"
        : "Must be a valid postgres:// or postgresql:// URL",
    });
  }

  const directUrl = readTrimmed(env, "DIRECT_URL");
  if (!directUrl) {
    push({
      id: "env.direct_url",
      category: "env",
      label: "DIRECT_URL",
      status: "WARN",
      state: "MISSING",
      detail: "Recommended non-pooler PostgreSQL URL for Prisma migrations",
    });
  } else {
    const urlInfo = inspectUrl(directUrl, ["postgres:", "postgresql:"]);
    push({
      id: "env.direct_url",
      category: "env",
      label: "DIRECT_URL",
      status: urlInfo.valid ? "PASS" : "FAIL",
      state: urlInfo.valid ? "SET" : "INVALID",
      detail: urlInfo.valid
        ? "Valid PostgreSQL direct URL format"
        : "Must be a valid postgres:// or postgresql:// URL",
    });
  }

  // 2. Auth & canonical site origin
  const nextAuthSecret = readTrimmed(env, "NEXTAUTH_SECRET");
  if (!nextAuthSecret) {
    push({
      id: "env.nextauth_secret",
      category: "env",
      label: "NEXTAUTH_SECRET",
      status: "FAIL",
      state: "MISSING",
      detail: "Required NextAuth signing secret (>= 32 chars)",
    });
  } else if (nextAuthSecret.length < 32) {
    push({
      id: "env.nextauth_secret",
      category: "env",
      label: "NEXTAUTH_SECRET",
      status: "FAIL",
      state: "WEAK",
      detail: "Must be at least 32 characters",
    });
  } else {
    push({
      id: "env.nextauth_secret",
      category: "env",
      label: "NEXTAUTH_SECRET",
      status: "PASS",
      state: "SET",
      detail: "Configured (>= 32 chars)",
    });
  }

  const nextAuthUrl = readTrimmed(env, "NEXTAUTH_URL");
  if (!nextAuthUrl) {
    push({
      id: "env.nextauth_url",
      category: "env",
      label: "NEXTAUTH_URL",
      status: "FAIL",
      state: "MISSING",
      detail: "Required canonical application origin URL",
    });
  } else {
    const urlInfo = inspectUrl(nextAuthUrl, ["https:", "http:"]);
    if (!urlInfo.valid) {
      push({
        id: "env.nextauth_url",
        category: "env",
        label: "NEXTAUTH_URL",
        status: "FAIL",
        state: "INVALID",
        detail: "Must be a valid http(s) URL",
      });
    } else if (urlInfo.protocol !== "https:") {
      push({
        id: "env.nextauth_url",
        category: "env",
        label: "NEXTAUTH_URL",
        status: "WARN",
        state: "SET_HTTP",
        detail: "Valid URL, but HTTPS is required for production deployments",
      });
    } else {
      push({
        id: "env.nextauth_url",
        category: "env",
        label: "NEXTAUTH_URL",
        status: "PASS",
        state: "SET",
        detail: "Valid HTTPS origin URL",
      });
    }
  }

  const siteUrl = readTrimmed(env, "NEXT_PUBLIC_SITE_URL");
  if (!siteUrl) {
    push({
      id: "env.next_public_site_url",
      category: "env",
      label: "NEXT_PUBLIC_SITE_URL",
      status: "WARN",
      state: "MISSING",
      detail: "Recommended public canonical site URL (SEO & share links)",
    });
  } else {
    const urlInfo = inspectUrl(siteUrl, ["https:", "http:"]);
    if (!urlInfo.valid) {
      push({
        id: "env.next_public_site_url",
        category: "env",
        label: "NEXT_PUBLIC_SITE_URL",
        status: "FAIL",
        state: "INVALID",
        detail: "Must be a valid http(s) URL",
      });
    } else if (urlInfo.protocol !== "https:") {
      push({
        id: "env.next_public_site_url",
        category: "env",
        label: "NEXT_PUBLIC_SITE_URL",
        status: "WARN",
        state: "SET_HTTP",
        detail: "Valid URL, but HTTPS is recommended for production",
      });
    } else {
      push({
        id: "env.next_public_site_url",
        category: "env",
        label: "NEXT_PUBLIC_SITE_URL",
        status: "PASS",
        state: "SET",
        detail: "Valid HTTPS site URL",
      });
    }
  }

  // 3. Analytics salt (required by src/lib/env.ts in production runtime)
  const analyticsSalt = readTrimmed(env, "ANALYTICS_SALT");
  const isProdNodeEnv = readTrimmed(env, "NODE_ENV") === "production";
  if (!analyticsSalt) {
    push({
      id: "env.analytics_salt",
      category: "env",
      label: "ANALYTICS_SALT",
      status: isProdNodeEnv ? "FAIL" : "WARN",
      state: "MISSING",
      detail: isProdNodeEnv
        ? "Required in production (>= 32 chars; enforced by src/lib/env.ts)"
        : "Required in production runtime (>= 32 chars)",
    });
  } else if (analyticsSalt.length < 32) {
    push({
      id: "env.analytics_salt",
      category: "env",
      label: "ANALYTICS_SALT",
      status: "FAIL",
      state: "WEAK",
      detail: "Must be at least 32 characters",
    });
  } else {
    push({
      id: "env.analytics_salt",
      category: "env",
      label: "ANALYTICS_SALT",
      status: "PASS",
      state: "SET",
      detail: "Configured (>= 32 chars)",
    });
  }

  // 4. Optional bootstrap/setup token (safe when unset after initial admin creation)
  const hasBootstrapToken = Boolean(
    readTrimmed(env, "ADMIN_BOOTSTRAP_TOKEN") || readTrimmed(env, "ADMIN_SETUP_TOKEN"),
  );
  push({
    id: "env.admin_bootstrap_token",
    category: "env",
    label: "ADMIN_BOOTSTRAP_TOKEN / ADMIN_SETUP_TOKEN",
    status: hasBootstrapToken ? "WARN" : "PASS",
    state: hasBootstrapToken ? "SET" : "UNSET",
    detail: hasBootstrapToken
      ? "Optional setup token is still set; remove after initial admin bootstrap"
      : "Unset (optional after initial admin setup)",
  });

  // 5. Payment gateway (ZarinPal or Zibal)
  const paymentProvider = (readTrimmed(env, "PAYMENT_PROVIDER") || "mock").toLowerCase();
  const hasZarinpal = Boolean(readTrimmed(env, "ZARINPAL_MERCHANT_ID"));
  const hasZibal = Boolean(readTrimmed(env, "ZIBAL_MERCHANT"));
  if (paymentProvider === "zarinpal") {
    if (!hasZarinpal) {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "FAIL",
        state: "MISSING",
        detail: "PAYMENT_PROVIDER=zarinpal requires ZARINPAL_MERCHANT_ID",
      });
    } else if (readTrimmed(env, "ZARINPAL_SANDBOX").toLowerCase() === "true") {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "WARN",
        state: "SANDBOX",
        detail: "ZarinPal credentials set, but ZARINPAL_SANDBOX=true",
      });
    } else {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "PASS",
        state: "SET",
        detail: "ZarinPal live payment credentials configured",
      });
    }
  } else if (paymentProvider === "zibal") {
    if (!hasZibal) {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "FAIL",
        state: "MISSING",
        detail: "PAYMENT_PROVIDER=zibal requires ZIBAL_MERCHANT",
      });
    } else if (readTrimmed(env, "ZIBAL_SANDBOX").toLowerCase() === "true") {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "WARN",
        state: "SANDBOX",
        detail: "Zibal credentials set, but ZIBAL_SANDBOX=true",
      });
    } else {
      push({
        id: "integrations.payment",
        category: "integrations",
        label: "Payment Gateway",
        status: "PASS",
        state: "SET",
        detail: "Zibal live payment credentials configured",
      });
    }
  } else if (paymentProvider === "mock") {
    push({
      id: "integrations.payment",
      category: "integrations",
      label: "Payment Gateway",
      status: "WARN",
      state: "MOCK",
      detail:
        hasZarinpal || hasZibal
          ? "Gateway credentials present while PAYMENT_PROVIDER=mock"
          : "PAYMENT_PROVIDER=mock (configure ZarinPal or Zibal before live checkout)",
    });
  } else {
    push({
      id: "integrations.payment",
      category: "integrations",
      label: "Payment Gateway",
      status: "FAIL",
      state: "INVALID",
      detail: "PAYMENT_PROVIDER must be mock, zarinpal, or zibal",
    });
  }

  // 6. Distributed Redis (Upstash / HTTP REST)
  const redisUrl =
    readTrimmed(env, "UPSTASH_REDIS_REST_URL") || readTrimmed(env, "REDIS_REST_URL");
  const redisToken =
    readTrimmed(env, "UPSTASH_REDIS_REST_TOKEN") || readTrimmed(env, "REDIS_REST_TOKEN");
  if (!redisUrl && !redisToken) {
    push({
      id: "integrations.redis",
      category: "integrations",
      label: "Redis (UPSTASH / REDIS_REST_URL)",
      status: "WARN",
      state: "MISSING",
      detail: "Unconfigured; falling back to process-local cache & rate limits",
    });
  } else if (!redisUrl || !redisToken) {
    push({
      id: "integrations.redis",
      category: "integrations",
      label: "Redis (UPSTASH / REDIS_REST_URL)",
      status: "FAIL",
      state: "PARTIAL",
      detail: "Both Redis REST URL and token must be set together",
    });
  } else {
    const urlInfo = inspectUrl(redisUrl, ["https:", "http:"]);
    push({
      id: "integrations.redis",
      category: "integrations",
      label: "Redis (UPSTASH / REDIS_REST_URL)",
      status: urlInfo.valid ? "PASS" : "FAIL",
      state: urlInfo.valid ? "SET" : "INVALID",
      detail: urlInfo.valid
        ? "HTTP REST Redis configured for distributed L2 cache & rate limiting"
        : "Redis REST URL must be a valid http(s) URL",
    });
  }

  // 7. S3 / ArvanCloud / R2 Object Storage
  const mediaDriver = (readTrimmed(env, "MEDIA_DRIVER") || "local").toLowerCase();
  if (mediaDriver === "s3") {
    const missingS3 = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter(
      (k) => !readTrimmed(env, k),
    );
    const s3Endpoint = readTrimmed(env, "S3_ENDPOINT");
    const s3Public = readTrimmed(env, "S3_PUBLIC_BASE_URL") || readTrimmed(env, "S3_PUBLIC_URL");
    const invalidEndpoint = Boolean(s3Endpoint) && !inspectUrl(s3Endpoint, ["https:", "http:"]).valid;
    const invalidPublic = Boolean(s3Public) && !inspectUrl(s3Public, ["https:", "http:"]).valid;

    if (missingS3.length > 0) {
      push({
        id: "integrations.storage",
        category: "integrations",
        label: "Media Storage (S3 / ArvanCloud / R2)",
        status: "FAIL",
        state: "MISSING",
        detail: `MEDIA_DRIVER=s3 missing required keys: ${missingS3.join(", ")}`,
      });
    } else if (invalidEndpoint || invalidPublic) {
      push({
        id: "integrations.storage",
        category: "integrations",
        label: "Media Storage (S3 / ArvanCloud / R2)",
        status: "FAIL",
        state: "INVALID",
        detail: "S3_ENDPOINT / S3_PUBLIC_BASE_URL must be valid http(s) URLs",
      });
    } else {
      push({
        id: "integrations.storage",
        category: "integrations",
        label: "Media Storage (S3 / ArvanCloud / R2)",
        status: "PASS",
        state: "SET",
        detail: "S3-compatible object storage credentials configured",
      });
    }
  } else if (mediaDriver === "local") {
    push({
      id: "integrations.storage",
      category: "integrations",
      label: "Media Storage (S3 / ArvanCloud / R2)",
      status: "WARN",
      state: "LOCAL",
      detail: "MEDIA_DRIVER=local; configure S3/ArvanCloud/R2 for multi-instance production",
    });
  } else {
    push({
      id: "integrations.storage",
      category: "integrations",
      label: "Media Storage (S3 / ArvanCloud / R2)",
      status: "FAIL",
      state: "INVALID",
      detail: "MEDIA_DRIVER must be local or s3",
    });
  }

  // 8. SMS Provider
  const hasSmsKey = Boolean(readTrimmed(env, "SMS_API_KEY"));
  push({
    id: "integrations.sms",
    category: "integrations",
    label: "SMS Provider (SMS_API_KEY)",
    status: hasSmsKey ? "PASS" : "WARN",
    state: hasSmsKey ? "SET" : "MISSING",
    detail: hasSmsKey
      ? "SMS provider API key configured"
      : "SMS_API_KEY not set; SMS OTP & transactional SMS stay disabled/local",
  });

  // 9. Transactional Email (Resend / HTTP)
  const emailTransport = readTrimmed(env, "BYTE_EMAIL_TRANSPORT").toLowerCase();
  const hasResendKey = Boolean(readTrimmed(env, "RESEND_API_KEY"));
  if (emailTransport === "resend") {
    push({
      id: "integrations.email",
      category: "integrations",
      label: "Transactional Email (Resend / HTTP)",
      status: hasResendKey ? "PASS" : "FAIL",
      state: hasResendKey ? "SET" : "MISSING",
      detail: hasResendKey
        ? "Resend email transport configured"
        : "BYTE_EMAIL_TRANSPORT=resend requires RESEND_API_KEY",
    });
  } else if (emailTransport === "http") {
    const endpoint = readTrimmed(env, "BYTE_EMAIL_ENDPOINT");
    const apiKey = readTrimmed(env, "BYTE_EMAIL_API_KEY");
    const validEndpoint = Boolean(endpoint) && inspectUrl(endpoint, ["https:", "http:"]).valid;
    const ready = validEndpoint && Boolean(apiKey);
    push({
      id: "integrations.email",
      category: "integrations",
      label: "Transactional Email (Resend / HTTP)",
      status: ready ? "PASS" : "FAIL",
      state: ready ? "SET" : "MISSING",
      detail: ready
        ? "Custom HTTP email transport configured"
        : "BYTE_EMAIL_TRANSPORT=http requires valid BYTE_EMAIL_ENDPOINT and BYTE_EMAIL_API_KEY",
    });
  } else if (!emailTransport || emailTransport === "console") {
    push({
      id: "integrations.email",
      category: "integrations",
      label: "Transactional Email (Resend / HTTP)",
      status: "WARN",
      state: "MISSING",
      detail: hasResendKey
        ? "RESEND_API_KEY is set, but BYTE_EMAIL_TRANSPORT is not set to resend"
        : "Set BYTE_EMAIL_TRANSPORT=resend and RESEND_API_KEY for production email",
    });
  } else {
    push({
      id: "integrations.email",
      category: "integrations",
      label: "Transactional Email (Resend / HTTP)",
      status: "FAIL",
      state: "INVALID",
      detail: "BYTE_EMAIL_TRANSPORT must be console, http, or resend",
    });
  }

  // 10. Internal Cron Secrets
  const hasReconcileSecret = Boolean(readTrimmed(env, "BYTE_RECONCILE_SECRET"));
  const hasInventorySecret = Boolean(readTrimmed(env, "BYTE_INVENTORY_SECRET"));
  const hasReminderSecret = Boolean(readTrimmed(env, "BYTE_MEMBERSHIP_REMINDER_SECRET"));
  const hasUnifiedCronSecret = Boolean(
    readTrimmed(env, "BYTE_CRON_SECRET") ||
      readTrimmed(env, "INTERNAL_CRON_SECRET") ||
      readTrimmed(env, "CRON_SECRET"),
  );
  if ((hasReconcileSecret && hasInventorySecret && hasReminderSecret) || hasUnifiedCronSecret) {
    push({
      id: "integrations.internal_cron",
      category: "integrations",
      label: "Internal Cron Secret",
      status: "PASS",
      state: "SET",
      detail: "Internal job authentication secrets configured",
    });
  } else if (hasReconcileSecret || hasInventorySecret || hasReminderSecret) {
    push({
      id: "integrations.internal_cron",
      category: "integrations",
      label: "Internal Cron Secret",
      status: "WARN",
      state: "PARTIAL",
      detail:
        "Partial cron secrets set (configure BYTE_RECONCILE_SECRET, BYTE_INVENTORY_SECRET, BYTE_MEMBERSHIP_REMINDER_SECRET or BYTE_CRON_SECRET)",
    });
  } else {
    push({
      id: "integrations.internal_cron",
      category: "integrations",
      label: "Internal Cron Secret",
      status: "WARN",
      state: "MISSING",
      detail:
        "Set BYTE_RECONCILE_SECRET, BYTE_INVENTORY_SECRET, and BYTE_MEMBERSHIP_REMINDER_SECRET (or BYTE_CRON_SECRET)",
    });
  }

  // 11. Workspace artifact: prisma/migrations
  const migrationsDir = path.join(rootDir, "prisma", "migrations");
  const migrationCount = countMigrationDirectories(migrationsDir);
  push({
    id: "artifacts.prisma_migrations",
    category: "artifacts",
    label: "prisma/migrations/",
    status: migrationCount > 0 ? "PASS" : "FAIL",
    state: migrationCount > 0 ? "PRESENT" : "MISSING",
    detail:
      migrationCount > 0
        ? `Found ${migrationCount} migrations`
        : "prisma/migrations/ directory is missing or empty",
  });

  // 12. Workspace artifact: .next-release build output
  const buildIdExists = pathExists(path.join(rootDir, ".next-release", "BUILD_ID"));
  const routesManifestExists = pathExists(
    path.join(rootDir, ".next-release", "routes-manifest.json"),
  );
  const buildReady = buildIdExists && routesManifestExists;
  push({
    id: "artifacts.next_release",
    category: "artifacts",
    label: ".next-release build",
    status: buildReady ? "PASS" : "WARN",
    state: buildReady ? "PRESENT" : "MISSING",
    detail: buildReady
      ? "BUILD_ID and routes-manifest.json present"
      : "Release build missing in .next-release/ (run `pnpm build` before deploy)",
  });

  // 13. Workspace artifact: critical route files
  const missingRoutes = CRITICAL_ROUTE_FILES.filter(
    (relPath) => !pathExists(path.join(rootDir, relPath)),
  );
  push({
    id: "artifacts.critical_routes",
    category: "artifacts",
    label: "Critical Routes (health/live/robots/sitemap)",
    status: missingRoutes.length === 0 ? "PASS" : "FAIL",
    state: missingRoutes.length === 0 ? "PRESENT" : "MISSING",
    detail:
      missingRoutes.length === 0
        ? `All ${CRITICAL_ROUTE_FILES.length} critical route files present`
        : `Missing route files: ${missingRoutes.join(", ")}`,
  });

  const summary = {
    pass: checks.filter((c) => c.status === "PASS").length,
    warn: checks.filter((c) => c.status === "WARN").length,
    fail: checks.filter((c) => c.status === "FAIL").length,
    total: checks.length,
  };

  return {
    ok: summary.fail === 0,
    strictOk: summary.fail === 0 && summary.warn === 0,
    summary,
    checks,
  };
}

/**
 * Resolve CLI exit code from a readiness report.
 * Returns 0 when zero FAILs (or zero FAILs + zero WARNs in strict mode), else 1.
 *
 * @param {ReadinessReport} report
 * @param {{ strict?: boolean }} [options]
 * @returns {0 | 1}
 */
export function resolveExitCode(report, options = {}) {
  const strict = Boolean(options.strict);
  return (strict ? report.strictOk : report.ok) ? 0 : 1;
}

/**
 * Format the readiness report as a crisp, secret-free PASS / WARN / FAIL table.
 *
 * @param {ReadinessReport} report
 * @returns {string}
 */
export function formatDeploymentReadinessReport(report) {
  const statusCol = 6;
  const stateCol = 9;
  const labelCol = Math.min(
    46,
    Math.max(18, ...report.checks.map((c) => c.label.length)),
  );

  /**
   * @param {string} text
   * @param {number} width
   */
  const pad = (text, width) =>
    text.length > width ? `${text.slice(0, width - 1)}…` : text.padEnd(width, " ");

  const header = `${pad("STATUS", statusCol)} | ${pad("STATE", stateCol)} | ${pad("CHECK", labelCol)} | DETAIL`;
  const divider = "-".repeat(header.length + 24);

  const lines = [
    "BYTE Deployment Readiness Preflight (env values are never inspected from disk or printed)",
    divider,
    header,
    divider,
    ...report.checks.map(
      (c) =>
        `${pad(c.status, statusCol)} | ${pad(c.state, stateCol)} | ${pad(c.label, labelCol)} | ${c.detail}`,
    ),
    divider,
    `SUMMARY: PASS=${report.summary.pass}  WARN=${report.summary.warn}  FAIL=${report.summary.fail}  TOTAL=${report.summary.total}`,
  ];

  return lines.join("\n");
}

function runCli() {
  const args = new Set(process.argv.slice(2));
  const strict = args.has("--strict");
  const json = args.has("--json");

  const report = evaluateDeploymentReadiness({
    env: process.env,
    rootDir: process.cwd(),
  });

  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatDeploymentReadinessReport(report)}\n`);
  }

  process.exitCode = resolveExitCode(report, { strict });
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  runCli();
}
