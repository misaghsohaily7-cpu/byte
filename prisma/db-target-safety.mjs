import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, "$2")]] : [];
  }));
}

export function loadNeonConfig(root = process.cwd(), overrides = process.env) {
  const file = path.join(root, ".env.neon.local");
  const local = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  return { ...local, ...overrides };
}

export function parsePostgresUrl(value, label = "database URL") {
  let url;
  try { url = new URL(value ?? ""); } catch { throw new Error(`${label} is missing or invalid; refusing a database operation.`); }
  if (!["postgresql:", "postgres:"].includes(url.protocol) || !url.hostname || !url.username || !url.password) {
    throw new Error(`${label} must be a complete PostgreSQL URL; refusing a database operation.`);
  }
  return {
    url,
    host: url.hostname.toLowerCase(),
    port: url.port || "5432",
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };
}

function canonicalHost(host) {
  return host.replace(/-pooler(?=\.)/, "");
}

export function sameDatabase(a, b) {
  return canonicalHost(a.host) === canonicalHost(b.host) && a.port === b.port &&
    a.database === b.database && a.user === b.user && a.password === b.password;
}

function endpointPairMatches(pooled, direct) {
  return sameDatabase(pooled, direct);
}

export function expectedNeonTestUrls(config = loadNeonConfig()) {
  const pooled = parsePostgresUrl(config.NEON_TEST_DATABASE_URL, "NEON_TEST_DATABASE_URL");
  const direct = parsePostgresUrl(config.NEON_TEST_DIRECT_URL, "NEON_TEST_DIRECT_URL");
  const devPooled = parsePostgresUrl(config.NEON_DEV_DATABASE_URL, "NEON_DEV_DATABASE_URL");
  const devDirect = parsePostgresUrl(config.NEON_DEV_DIRECT_URL, "NEON_DEV_DIRECT_URL");
  if (!endpointPairMatches(pooled, direct) || !endpointPairMatches(devPooled, devDirect)) {
    throw new Error("Neon pooled and direct URLs do not identify matching project/database credentials.");
  }
  if (canonicalHost(pooled.host) === canonicalHost(devPooled.host) || pooled.database === "byte") {
    throw new Error("Neon test and development projects must be separate; refusing test database access.");
  }
  const testPooledUrl = new URL(pooled.url);
  const testDirectUrl = new URL(direct.url);
  testPooledUrl.pathname = "/byte_test";
  testDirectUrl.pathname = "/byte_test";
  if (testPooledUrl.searchParams.get("sslmode") !== "require" || testDirectUrl.searchParams.get("sslmode") !== "require") {
    throw new Error("Neon database URLs must require TLS.");
  }
  return { pooled: testPooledUrl, direct: testDirectUrl, sourcePooled: pooled, sourceDirect: direct };
}

export function assertConfiguredNeonTarget(target, databaseUrl, directUrl, config = loadNeonConfig()) {
  const actualPooled = parsePostgresUrl(databaseUrl, "DATABASE_URL");
  const actualDirect = parsePostgresUrl(directUrl, "DIRECT_URL");
  const expected = target === "test"
    ? expectedNeonTestUrls(config)
    : {
        pooled: new URL(config.NEON_DEV_DATABASE_URL),
        direct: new URL(config.NEON_DEV_DIRECT_URL),
      };
  const expectedPooled = parsePostgresUrl(expected.pooled, `${target} pooled URL`);
  const expectedDirect = parsePostgresUrl(expected.direct, `${target} direct URL`);
  if (!sameDatabase(actualPooled, expectedPooled) || !sameDatabase(actualDirect, expectedDirect) ||
      !endpointPairMatches(actualPooled, actualDirect)) {
    throw new Error(`Database URLs do not match the allowlisted Neon ${target} project; refusing a database write.`);
  }
  if (target === "test" && actualPooled.database !== "byte_test") {
    throw new Error("Test operations must use the dedicated byte_test database.");
  }
  return { pooled: actualPooled, direct: actualDirect };
}
