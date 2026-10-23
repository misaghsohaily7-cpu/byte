import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";

/**
 * Branded 1200×630 OG card — auto-injected as og:image + twitter:image for
 * every route by the App Router file convention (the SPA shell is one route,
 * so this is the site-wide share card).
 *
 * Rendered with satori (flex layouts only). Fonts: Estedad LATIN subset from
 * @fontsource — satori's opentype parser cannot handle the arabic subset's
 * Chaining Contextual Substitution tables (lookupType 6), so the FA tagline
 * lives in the metadata/alt text instead; the card itself is latin-only.
 */

export const alt = "BYTE — Digital Food Culture | دیجیتال فود کالچر";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontDir = "node_modules/@fontsource/estedad/files";
const font = (file: string) => readFileSync(join(process.cwd(), fontDir, file));

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#f6f0e1",
          padding: "56px 64px",
          justifyContent: "space-between",
        }}
      >
        {/* ink top rail — echoes the site's border-b-2 */}
        <div style={{ display: "flex", height: 10, backgroundColor: "#211a12", margin: "-56px -64px 0" }} />

        {/* header: wordmark + pixel badge */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 36 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 88, fontWeight: 800, color: "#211a12", letterSpacing: -4 }}>
            BYTE
            <div style={{ display: "flex", flexDirection: "column", gap: 3, marginLeft: 18 }}>
              {[
                ["#c65d3e", "#8bc34a", "#f2b72e"],
                ["#e8432d", "#7a4a2b", "#2d718f"],
              ].map((row, rowIndex) => (
                <div key={rowIndex} style={{ display: "flex", gap: 3 }}>
                  {row.map((color, pixelIndex) => (
                    <div key={pixelIndex} style={{ display: "flex", width: 12, height: 12, backgroundColor: color }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              backgroundColor: "#211a12",
              color: "#f2b72e",
              fontSize: 20,
              padding: "10px 16px",
              letterSpacing: 4,
            }}
          >
            EST.1404 · v1.0.0
          </div>
        </div>

        {/* middle: taglines + pixel crumb */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 800, color: "#211a12", letterSpacing: -1 }}>
              DIGITAL FOOD CULTURE
            </div>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 400, color: "#c2321f", letterSpacing: 2 }}>
              BILINGUAL FOOD PLATFORM · RETRO DIGITAL SOUL (FA/EN)
            </div>
          </div>

          {/* 8-bit CRUMB — toast built from divs, the mascot of lost pages */}
          <div
            style={{
              display: "flex",
              width: 160,
              height: 200,
              flexShrink: 0,
              backgroundColor: "#7a4a2b",
              border: "8px solid #211a12",
              borderRadius: 0,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ display: "flex", width: 80, height: 108, backgroundColor: "#fffdf6", border: "6px solid #211a12", alignItems: "flex-start" }}>
              <div style={{ display: "flex", width: 24, height: 12, backgroundColor: "#f2b72e", margin: 12 }} />
              <div style={{ display: "flex", width: 12, height: 12, backgroundColor: "#e8432d", marginTop: 12 }} />
            </div>
          </div>
        </div>

        {/* world chips */}
        <div style={{ display: "flex", gap: 20 }}>
          {[
            { label: "BAKERY", bg: "#f2b72e", fg: "#211a12" },
            { label: "PASTRY", bg: "#e8432d", fg: "#fffdf6" },
            { label: "COFFEE", bg: "#7a4a2b", fg: "#fffdf6" },
            { label: "DRINKS", bg: "#2d718f", fg: "#fffdf6" },
          ].map((c) => (
            <div
              key={c.label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                border: "4px solid #211a12",
                backgroundColor: c.bg,
                color: c.fg,
                fontSize: 24,
                fontWeight: 800,
                padding: "10px 20px",
                letterSpacing: 3,
              }}
            >
              {c.label}
            </div>
          ))}
        </div>

        {/* footer rail */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "4px solid #d9cdb2",
            paddingTop: 22,
            color: "#5c5344",
            fontSize: 22,
            letterSpacing: 3,
          }}
        >
          <div style={{ display: "flex", color: "#211a12" }}>byte.food</div>
          <div style={{ display: "flex" }}>RECIPES AS CODE · FIELD NOTES · BAKER&apos;S %</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Estedad", data: font("estedad-latin-400-normal.woff"), weight: 400, style: "normal" },
        { name: "Estedad", data: font("estedad-latin-600-normal.woff"), weight: 600, style: "normal" },
        { name: "Estedad", data: font("estedad-latin-800-normal.woff"), weight: 800, style: "normal" },
      ],
    },
  );
}
