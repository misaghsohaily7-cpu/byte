import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { assertTestDatabaseEnvironment } from "../prisma/test-db-safety.mjs";

const root = process.cwd();
const containerName = "byte-test-postgres";
const volumeName = "byte-test-pgdata";
const appEnvPath = path.join(root, ".env.test.local");
const dockerEnvPath = path.join(root, ".env.test.docker");
let expectedPassword;

function run(args, { capture = false } = {}) {
  const result = spawnSync("docker", args, { cwd: root, encoding: "utf8", windowsHide: true, stdio: capture ? "pipe" : "inherit" });
  if (result.error || result.status !== 0) throw new Error(`Docker operation failed (${args[0]}).`);
  return result.stdout?.trim() ?? "";
}

function inspect(name) {
  const result = spawnSync("docker", ["inspect", name], { cwd: root, encoding: "utf8", windowsHide: true });
  if (result.status !== 0) return null;
  return JSON.parse(result.stdout)[0];
}

function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    return match ? [[match[1], match[2]]] : [];
  }));
}

async function assertPortFree(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", () => reject(new Error(`127.0.0.1:${port} is already occupied; test DB was not started.`)));
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}

function verifyIdentity(container) {
  const hostPort = container?.HostConfig?.PortBindings?.["5432/tcp"]?.[0];
  const mount = container?.Mounts?.find((item) => item.Destination === "/var/lib/postgresql/data");
  if (
    container?.Config?.Image !== "postgres:16-alpine" ||
    container?.Config?.Labels?.["byte.managed-by"] !== "byte-test-db" ||
    container?.Config?.Env?.some((entry) => entry === "POSTGRES_USER=byte_test") !== true ||
    container?.Config?.Env?.some((entry) => entry === "POSTGRES_DB=byte_test") !== true ||
    container?.Config?.Env?.some((entry) => entry === `POSTGRES_PASSWORD=${expectedPassword}`) !== true ||
    hostPort?.HostIp !== "127.0.0.1" ||
    hostPort?.HostPort !== "5433" ||
    mount?.Name !== volumeName
  ) {
    throw new Error("Existing test container does not match the expected isolated database; preserving it and stopping.");
  }
}

function ensureEnvFiles() {
  let app = {};
  if (existsSync(appEnvPath)) app = parseEnv(readFileSync(appEnvPath, "utf8"));
  let password = app.BYTE_TEST_POSTGRES_PASSWORD;
  if (password && password.length < 32) throw new Error("Existing test database password is too short; preserving files and refusing to connect.");
  if (!password) password = randomBytes(32).toString("hex");
  expectedPassword = password;
  const dbUrl = `postgresql://byte_test:${password}@127.0.0.1:5433/byte_test?schema=public`;
  const accountPassword = app.BYTE_TEST_ACCOUNT_PASSWORD ?? randomBytes(32).toString("base64url");
  if (!app.BYTE_TEST_DATABASE_URL) {
    const values = [
      "# Generated for the isolated local test database. Never commit this file.",
      `BYTE_TEST_DATABASE_URL=${dbUrl}`,
      `BYTE_TEST_DIRECT_URL=${dbUrl}`,
      `BYTE_TEST_POSTGRES_PASSWORD=${password}`,
      `BYTE_TEST_ACCOUNT_PASSWORD=${accountPassword}`,
    ].join("\n") + "\n";
    writeFileSync(appEnvPath, values, { flag: "wx", mode: 0o600 });
  }
  if (!existsSync(dockerEnvPath)) {
    writeFileSync(dockerEnvPath, `POSTGRES_DB=byte_test\nPOSTGRES_USER=byte_test\nPOSTGRES_PASSWORD=${password}\n`, { flag: "wx", mode: 0o600 });
  }
  const finalApp = parseEnv(readFileSync(appEnvPath, "utf8"));
  const finalDocker = parseEnv(readFileSync(dockerEnvPath, "utf8"));
  if (finalDocker.POSTGRES_PASSWORD !== password || finalDocker.POSTGRES_USER !== "byte_test" || finalDocker.POSTGRES_DB !== "byte_test") {
    throw new Error("Local test DB credential files do not agree; preserving them and refusing to connect.");
  }
  assertTestDatabaseEnvironment(finalApp);
  if (!finalApp.BYTE_TEST_ACCOUNT_PASSWORD || finalApp.BYTE_TEST_ACCOUNT_PASSWORD.length < 24) {
    throw new Error("Test account password in .env.test.local is invalid; the file was left unchanged.");
  }
}

ensureEnvFiles();
const existing = inspect(containerName);
if (existing) {
  verifyIdentity(existing);
  if (!existing.State.Running) run(["start", containerName]);
} else {
  const volume = spawnSync("docker", ["volume", "inspect", volumeName], { cwd: root, encoding: "utf8", windowsHide: true });
  if (volume.status === 0) {
    const metadata = JSON.parse(volume.stdout)[0];
    if (metadata?.Labels?.["byte.managed-by"] !== "byte-test-db") {
      throw new Error("A volume with the reserved test name already exists and is not owned by this setup; preserving it.");
    }
  } else {
    run(["volume", "create", "--label", "byte.managed-by=byte-test-db", "--label", "byte.purpose=isolated-test", volumeName]);
  }
  await assertPortFree(5433);
  run([
    "run", "--detach", "--name", containerName,
    "--label", "byte.managed-by=byte-test-db",
    "--restart", "unless-stopped",
    "--env-file", dockerEnvPath,
    "--publish", "127.0.0.1:5433:5432",
    "--volume", `${volumeName}:/var/lib/postgresql/data`,
    "--health-cmd", "pg_isready -U byte_test -d byte_test",
    "--health-interval", "2s", "--health-timeout", "3s", "--health-retries", "30",
    "postgres:16-alpine",
  ]);
}

let healthy = false;
for (let attempt = 0; attempt < 45; attempt++) {
  const state = inspect(containerName);
  if (!state) throw new Error("Test container disappeared during startup; no primary database was contacted.");
  verifyIdentity(state);
  if (state.State.Health?.Status === "healthy") { healthy = true; break; }
  if (state.State.Health?.Status === "unhealthy") throw new Error("Isolated PostgreSQL test container reported unhealthy; leaving it intact for diagnosis.");
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
if (!healthy) throw new Error("Isolated PostgreSQL test container did not become healthy within 45 seconds.");

const fileEnv = parseEnv(readFileSync(appEnvPath, "utf8"));
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
if (!existsSync(prismaCli) || !existsSync(path.join(root, "node_modules", ".prisma", "client", "index.js"))) {
  throw new Error("Locked Prisma dependencies or generated client are missing; run pnpm install --frozen-lockfile first.");
}
console.log("Applying committed migrations to 127.0.0.1:5433/byte_test.");
const migrated = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  cwd: root,
  env: { ...process.env, ...fileEnv, NODE_ENV: "test", DATABASE_URL: fileEnv.BYTE_TEST_DATABASE_URL, DIRECT_URL: fileEnv.BYTE_TEST_DIRECT_URL },
  stdio: "inherit",
  windowsHide: true,
});
if (migrated.error) throw migrated.error;
if (migrated.status !== 0) process.exit(migrated.status ?? 1);
console.log("Isolated BYTE test database is ready. Test credentials remain in ignored local env files.");
