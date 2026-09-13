/**
 * BK1 — shared helpers for the docker-native backup/restore scripts.
 *
 * Reality this encodes (audited 2026-09 BK1):
 *  - Postgres runs in the `byte-postgres` container (postgres:16-alpine) with
 *    the FULL client toolset (pg_dump/pg_restore/psql/createdb) — there is NO
 *    pg tooling on the Windows host, so EVERY pg command goes through
 *    `docker exec`, and every file crosses via `docker cp`.
 *  - Binary safety: pg_dump never streams through docker's stdout — it writes
 *    an in-container /tmp file that is `docker cp`-ed out (byte-exact).
 *  - Sandbox safety: stdout capture writes to a real FILE descriptor (never a
 *    named pipe), stderr inherits to the console.
 */
import { readFileSync, statSync, unlinkSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { join } from "node:path";

export const CONTAINER = process.env.PG_CONTAINER || "byte-postgres";

export interface DbInfo {
  user: string;
  password: string;
  host: string; // inside-docker we talk over the local socket: host/port unused
  port: string;
  db: string;
  url: string;
}

/** Parse DIRECT_URL (preferred) or DATABASE_URL from env / .env. */
export function dbInfo(): DbInfo {
  let url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
  if (!url) {
    try {
      const env = readFileSync(".env", "utf8");
      const m =
        env.match(/DIRECT_URL\s*=\s*"?([^"\r\n]+)"?/) ||
        env.match(/DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/);
      url = m ? m[1] : "";
    } catch {
      /* env must have provided it */
    }
  }
  const m = url.match(
    /postgres(?:ql)?:\/\/([^:]+):([^@]*)@([^/:]+):?(\d*)\/([\w-]+)/,
  );
  if (!m) {
    console.error("FATAL: could not parse a postgresql URL from env/.env");
    process.exit(1);
  }
  return { user: m[1], password: m[2], host: m[3], port: m[4] || "5432", db: m[5], url };
}

export interface DockerResult {
  status: number;
  stdout: string; // populated only when capture() requested
  outPath?: string;
}

/**
 * docker exec (…) — args already start AFTER `exec`.
 * mode "inherit": stdout passes through to the console.
 * mode "capture": stdout goes to a temp FILE (fd — no named pipes); returned
 * trimmed and the file is removed.
 */
export function docker(
  execArgs: string[],
  opts: { mode?: "inherit" | "capture"; env?: Record<string, string> } = {},
): DockerResult {
  // NB: this docker CLI build rejects `exec -T` — no TTY flags.
  const pre: string[] = ["exec"];
  for (const [k, v] of Object.entries(opts.env ?? {})) pre.push("-e", `${k}=${v}`);
  pre.push(CONTAINER, ...execArgs);
  if (opts.mode === "capture") {
    const outPath = `_docker-capture.${process.pid}.${Date.now()}.tmp`;
    const fd = openSync(outPath, "w");
    const r = spawnSync("docker", [...pre], { stdio: ["ignore", fd, "inherit"] });
    closeSync(fd);
    let stdout = "";
    try {
      stdout = readFileSync(outPath, "utf8");
    } finally {
      try {
        unlinkSync(outPath);
      } catch {
        /* best effort */
      }
    }
    return { status: r.status ?? 1, stdout };
  }
  const r = spawnSync("docker", [...pre], { stdio: ["ignore", "inherit", "inherit"] });
  return { status: r.status ?? 1, stdout: "" };
}

/** docker cp <host> <container> OR <container> <host> (paths as "byte:/x"). */
export function dockerCp(from: string, to: string): DockerResult {
  const r = spawnSync("docker", ["cp", from, to], { stdio: ["ignore", "inherit", "inherit"] });
  return { status: r.status ?? 1, stdout: "" };
}

/** psql -Atc convenience against a specific database (capture). */
export function psql(dbName: string, sql: string, info: DbInfo): DockerResult {
  return docker(
    ["psql", "-U", info.user, "-d", dbName, "-A", "-t", "-F", "|", "-c", sql],
    { mode: "capture", env: { PGPASSWORD: info.password } },
  );
}

/** YYYYMMDD-HHMM stamp (local time — sorts lexicographically). */
export function stamp(): string {
  const d = new Date();
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `-${p(d.getHours())}${p(d.getMinutes())}`
  );
}

/** newest file matching prefix+ext in dir, or null. */
export function newest(dir: string, prefix: string, ext: string): string | null {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  const hit = names.filter((f) => f.startsWith(prefix) && f.endsWith(ext)).sort().reverse()[0];
  return hit ? join(dir, hit) : null;
}

export function fileSize(path: string): number {
  try {
    return statSync(path).size;
  } catch {
    return -1;
  }
}
