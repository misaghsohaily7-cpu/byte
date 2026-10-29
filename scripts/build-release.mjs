import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");

function run(label, command, args, env = process.env) {
  console.log(`BYTE release: ${label}`);
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" && command.endsWith(".cmd") });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const env = { ...process.env, NODE_ENV: "production" };
if (!existsSync(path.join(root, "node_modules", ".prisma", "client", "index.js"))) {
  throw new Error("Prisma Client is missing; run `pnpm install --frozen-lockfile` or `pnpm db:generate` before building.");
}
// Webpack is used for the release build because Windows' restricted local
// environment denies Turbopack's package junction creation in the standalone
// output tree. This flag is supported by the installed Next.js release.
run("compile", process.execPath, [nextCli, "build", "--webpack"], env);
run("package static assets", process.execPath, [path.join(root, "scripts", "copy-standalone-assets.mjs")], env);
