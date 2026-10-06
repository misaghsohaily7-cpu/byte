/**
 * design-audit-inventory.mjs — Phase 1 static design inventory.
 * Scans src/**\/*.{ts,tsx,css} and writes design-audit/inventory.json.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(SRC);
const read = (f) => fs.readFileSync(f, "utf8");
const all = files.map((f) => ({ f, text: read(f) }));
const codeFiles = all.filter((x) => !x.f.endsWith(".css"));

function countMatches(re) {
  const map = new Map();
  for (const { text } of codeFiles) {
    for (const m of text.matchAll(re)) {
      const k = m[0];
      map.set(k, (map.get(k) ?? 0) + 1);
    }
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

const hexColors = countMatches(/#[0-9a-fA-F]{3,8}\b/g);
const fontSizes = countMatches(/\btext-(?:\[[^\]]+\]|(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl))\b/g);
const fontWeights = countMatches(/\bfont-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|display|mono|pixel|sans|serif)\b/g);
const paddings = countMatches(/\bp(?:x|y|t|b|l|r)?-(?:\[[^\]]+\]|\d+(?:\.\d+)?)/g);
const margins = countMatches(/\bm(?:x|y|t|b|l|r|s|e)?-(?:\[[^\]]+\]|\d+(?:\.\d+)?|auto)/g);
const gaps = countMatches(/\bgap-(?:\[[^\]]+\]|\d+(?:\.\d+)?)/g);
const radius = countMatches(/\brounded(?:-[a-z]+)?\b/g);
const breakpoints = {
  sm: (all.map((x) => (x.text.match(/\bsm:/g) ?? []).length).reduce((a, b) => a + b, 0)),
  md: (all.map((x) => (x.text.match(/\bmd:/g) ?? []).length).reduce((a, b) => a + b, 0)),
  lg: (all.map((x) => (x.text.match(/\blg:/g) ?? []).length).reduce((a, b) => a + b, 0)),
  xl: (all.map((x) => (x.text.match(/\bxl:/g) ?? []).length).reduce((a, b) => a + b, 0)),
  "2xl": (all.map((x) => (x.text.match(/\b2xl:/g) ?? []).length).reduce((a, b) => a + b, 0)),
};

const ariaLabel = all.map((x) => (x.text.match(/aria-label/g) ?? []).length).reduce((a, b) => a + b, 0);
const imgTags = all.flatMap((x) => x.text.match(/<img\b[^>]*>/g) ?? []);
const imgsNoAlt = imgTags.filter((t) => !/\balt=/.test(t)).length;
const imgTagsAll = imgTags.length;
const buttons = all.map((x) => (x.text.match(/<button\b/g) ?? []).length).reduce((a, b) => a + b, 0);
const anchors = all.map((x) => (x.text.match(/<a\b/g) ?? []).length).reduce((a, b) => a + b, 0);
const nextLinks = all.map((x) => (x.text.match(/<Link\b/g) ?? []).length).reduce((a, b) => a + b, 0);
const h1 = all.map((x) => (x.text.match(/<h1\b/g) ?? []).length).reduce((a, b) => a + b, 0);

// components
const compDir = path.join(SRC, "components");
const compFiles = fs.existsSync(compDir) ? walk(compDir).filter((f) => f.endsWith(".tsx")) : [];
const components = compFiles
  .map((f) => path.basename(f, ".tsx"))
  .filter((n) => !n.endsWith(".test"))
  .map((name) => {
    let uses = 0;
    for (const { f, text } of all) {
      const base = path.basename(f, path.extname(f));
      if (base === name) continue; // don't count self
      uses += (text.match(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g")) ?? []).length;
    }
    return { name, uses };
  })
  .sort((a, b) => b.uses - a.uses);

// css variables / theming
const globals = fs.readFileSync(path.join(SRC, "app", "globals.css"), "utf8");
const verticalBlocks = [...globals.matchAll(/\[data-vertical="([^"]+)"\]\s*\{([\s\S]*?)\}/g)].map((m) => {
  const vars = {};
  for (const v of m[2].matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
  return { token: m[1], vars };
});
const rootVars = {};
const rootBlock = /:root\s*\{([\s\S]*?)\}/.exec(globals);
if (rootBlock) for (const v of rootBlock[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) rootVars[v[1]] = v[2].trim();
const fontFaces = [...globals.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((m) => {
  const name = /font-family:\s*([^;]+);/.exec(m[1])?.[1]?.trim();
  const src = /src:\s*([^;]+);/.exec(m[1])?.[1]?.trim();
  return { name, src: src?.slice(0, 80) };
});
const fontFamilyDecls = [...globals.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim());

const out = {
  generatedAt: new Date().toISOString(),
  fileCount: files.length,
  hexColors,
  fontSizes,
  fontWeights,
  paddings: paddings.slice(0, 40),
  margins: margins.slice(0, 40),
  gaps: gaps.slice(0, 40),
  radius,
  breakpoints,
  a11y: { ariaLabel, imgTags: imgTagsAll, imgsNoAlt, buttons, anchors, nextLinks, h1 },
  components,
  osReadme: {
    verticalBlocks,
    rootVars,
    fontFaces,
    fontFamilyDecls,
  },
};

fs.mkdirSync(path.join(ROOT, "design-audit"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "design-audit", "inventory.json"), JSON.stringify(out, null, 2));
console.log("wrote design-audit/inventory.json");
console.log("hex colors:", hexColors.length, "| components:", components.length, "| vertical blocks:", verticalBlocks.length, "| font-faces:", fontFaces.length);
