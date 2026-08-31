/**
 * One-shot generator: pixel-bread placeholder SVGs for seed content.
 * Run with: bun scripts/gen-placeholders.ts
 * Writes to public/img/*.svg — retro placeholders until real photography lands.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const INK = "#211A12";
const CRUST = "#7A4A2B";
const CRUMB_BG = "#FFFDF6";
const PAGE_BG = "#EDE4CD";
const SOFT = "#5C5344";

// 12×12 CRUMB pixel map (same mascot as the UI)
const CRUMB_MAP = [
  "....OOOO..M.",
  "..OCCCCCO...",
  ".OCBBBBBBO.M",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBMMBBCO..",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCBBBBBBCO.",
  ".OCCCCCCCCO.",
  ".OOOOOOOOOO.",
];

interface Target {
  file: string;
  accent: string;
  label: string;
}

const TARGETS: Target[] = [
  { file: "napoletana-pizza", accent: "#F2B72E", label: "PIZZA_NAPOLETANA" },
  { file: "barbari-bread", accent: "#C2321F", label: "BARBARI_BREAD" },
  { file: "focaccia", accent: "#7E7C3F", label: "FOCACCIA_GENOVESE" },
  { file: "hydration", accent: "#2E9C5C", label: "WHAT_IS_HYDRATION" },
  { file: "flour-guide", accent: "#7A4A2B", label: "FLOUR_GUIDE" },
  { file: "cold-fermentation", accent: "#E8432D", label: "COLD_FERMENTATION" },
];

function breadRects(scale: number, offsetX: number, offsetY: number, accent: string): string {
  const palette: Record<string, string> = {
    O: INK,
    C: CRUST,
    B: CRUMB_BG,
    M: accent,
  };
  const rects: string[] = [];
  CRUMB_MAP.forEach((row, y) => {
    row.split("").forEach((ch, x) => {
      const fill = palette[ch];
      if (!fill) return;
      rects.push(
        `<rect x="${offsetX + x * scale}" y="${offsetY + y * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`,
      );
    });
  });
  return rects.join("\n    ");
}

function scatterDots(accent: string): string {
  const positions = [
    [90, 120], [680, 100], [710, 420], [80, 430], [380, 90], [420, 500],
  ];
  return positions
    .map(
      ([x, y], i) =>
        `<rect x="${x}" y="${y}" width="${i % 2 ? 12 : 18}" height="${i % 2 ? 12 : 18}" fill="${i % 3 === 0 ? accent : INK}" opacity="${i % 3 === 0 ? 1 : 0.25}"/>`,
    )
    .join("\n    ");
}

function svgFor(t: Target): string {
  const scale = 26;
  const w = 12 * scale; // 312
  const offsetX = Math.round((800 - w) / 2);
  const offsetY = 110;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" shape-rendering="crispEdges">
  <rect width="800" height="600" fill="${PAGE_BG}"/>
  <rect x="12" y="12" width="776" height="576" fill="none" stroke="${INK}" stroke-width="4"/>
  ${scatterDots(t.accent)}
  ${breadRects(scale, offsetX, offsetY, t.accent)}
  <text x="400" y="512" font-family="'IBM Plex Mono','Courier New',monospace" font-size="22" font-weight="700" letter-spacing="8" fill="${SOFT}" text-anchor="middle">${t.label}</text>
  <text x="400" y="552" font-family="'IBM Plex Mono','Courier New',monospace" font-size="14" letter-spacing="4" fill="${INK}" text-anchor="middle" opacity="0.55">[ PLACEHOLDER · BYTE ]</text>
</svg>
`;
}

const outDir = join(process.cwd(), "public", "img");
mkdirSync(outDir, { recursive: true });
for (const t of TARGETS) {
  writeFileSync(join(outDir, `${t.file}.svg`), svgFor(t));
  console.log(`wrote public/img/${t.file}.svg`);
}
console.log("done.");
