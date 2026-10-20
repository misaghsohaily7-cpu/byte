import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const staticSource = path.join(root, ".next", "static");
const publicSource = path.join(root, "public");
const standaloneRoot = path.join(root, ".next", "standalone");
const standaloneNext = path.join(standaloneRoot, ".next");

if (!existsSync(staticSource) || !existsSync(standaloneRoot)) {
  throw new Error("Next.js standalone build output is missing; run `next build` first.");
}

mkdirSync(standaloneNext, { recursive: true });
cpSync(staticSource, path.join(standaloneNext, "static"), { recursive: true, force: true });

if (existsSync(publicSource)) {
  cpSync(publicSource, path.join(standaloneRoot, "public"), { recursive: true, force: true });
}
