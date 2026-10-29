import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import nextEnv from "@next/env";
import path from "node:path";

const root = process.cwd();
const buildDir = process.env.BYTE_NEXT_DIST_DIR ?? ".next-release";
const server = path.join(root, buildDir, "standalone", "server.js");
if (!existsSync(server)) throw new Error("Standalone release server is missing; run `pnpm build` first.");

process.env.NODE_ENV = "production";
nextEnv.loadEnvConfig(root, false);

const child = spawn(process.execPath, [server], { cwd: root, env: process.env, stdio: "inherit", windowsHide: true });
child.on("error", (error) => {
  console.error(`Could not start standalone release server: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = signal === "SIGINT" ? 130 : signal === "SIGTERM" ? 143 : code ?? 1;
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
