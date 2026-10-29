import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const buildDir = process.env.NODE_ENV === "production"
  ? process.env.BYTE_NEXT_DIST_DIR ?? ".next-release"
  : ".next";
const absoluteBuildDir = path.resolve(root, buildDir);
const relativeBuildDir = path.relative(root, absoluteBuildDir);
if (!relativeBuildDir || relativeBuildDir.startsWith(`..${path.sep}`) || path.isAbsolute(relativeBuildDir)) {
  throw new Error("BYTE_NEXT_DIST_DIR must resolve to a directory inside the project.");
}
const staticSource = path.join(root, buildDir, "static");
const publicSource = path.join(root, "public");
const standaloneRoot = path.join(root, buildDir, "standalone");
// Next embeds the configured distDir name in standalone/server.js. Assets
// must be placed under that same directory (for example
// standalone/.next-release/static), not a hard-coded standalone/.next.
const standaloneNext = path.join(standaloneRoot, relativeBuildDir);

if (!existsSync(staticSource) || !existsSync(standaloneRoot)) {
  throw new Error("Next.js standalone build output is missing; run `next build` first.");
}

mkdirSync(standaloneNext, { recursive: true });
cpSync(staticSource, path.join(standaloneNext, "static"), { recursive: true, force: true });

if (existsSync(publicSource)) {
  cpSync(publicSource, path.join(standaloneRoot, "public"), { recursive: true, force: true });
}
