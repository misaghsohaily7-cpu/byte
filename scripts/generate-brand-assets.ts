/** Regenerate distributable artwork from the same geometry used by React. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BYTE_LOGO_PATHS, BYTE_LOGO_PIXELS, BYTE_LOGO_PIXEL_SIZE, BYTE_LOGO_VIEWBOX, byteLogoPixelMotion } from "../src/lib/brand-logo";

const publicDir = new URL("../public/brand/", import.meta.url);
const designDir = new URL("../design/byte-pixel-bite/", import.meta.url);
await mkdir(publicDir, { recursive: true });
await mkdir(designDir, { recursive: true });

function artwork(ink: string, animated = false) {
  return BYTE_LOGO_PATHS.map((d) => `<path d="${d}" fill="${ink}"/>`).join("") +
    BYTE_LOGO_PIXELS.map((pixel, index) => {
      const style = animated ? ` class="byte-logo-pixel" style="${Object.entries(byteLogoPixelMotion(pixel, index)).map(([key, value]) => `${key}:${value}`).join(";")}"` : "";
      return `<rect x="${pixel.x}" y="${pixel.y}" width="${BYTE_LOGO_PIXEL_SIZE}" height="${BYTE_LOGO_PIXEL_SIZE}" fill="${pixel.color}"${style}/>`;
    }).join("");
}

function svg(ink: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BYTE_LOGO_VIEWBOX}" role="img" aria-label="BYTE"><title>BYTE — Six Pixel Bites</title>${artwork(ink)}</svg>`;
}

const staticLogo = svg("#211a12");
await writeFile(new URL("byte-logo.svg", publicDir), staticLogo);
await writeFile(new URL("byte-logo-light.svg", publicDir), svg("#fffdf6"));
await writeFile(new URL("../public/logo.svg", import.meta.url), staticLogo);

const motionCss = await readFile(new URL("../src/components/brand/byte-logo.css", import.meta.url), "utf8");
const animatedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -150 2852 962" role="img" aria-label="BYTE — six pixels separating and assembling" style="color:#211a12"><title>BYTE — Six Pixel Assembly</title><style>${motionCss}\n@media (prefers-reduced-motion: no-preference){.byte-logo-pixel{animation:byte-pixel-assemble 2800ms cubic-bezier(.22,.68,.24,1) var(--pixel-delay) infinite both;}}</style>${artwork("#211a12", true)}</svg>`;
await writeFile(new URL("byte-logo-animated.svg", publicDir), animatedSvg);
await writeFile(new URL("byte-logo-animated.svg", designDir), animatedSvg);

// A compact crop of the official E and signature remains legible as an app icon.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="1740 -140 960 960" role="img" aria-label="BYTE"><rect x="1740" y="-140" width="960" height="960" fill="#f6f0e1"/>${artwork("#211a12").replace(BYTE_LOGO_PATHS.slice(0, 3).map(d => `<path d="${d}" fill="#211a12"/>`).join(""), "")}</svg>`;
await writeFile(new URL("../src/app/icon.svg", import.meta.url), icon);
await sharp(Buffer.from(icon)).resize(192, 192).png().toFile(fileURLToPath(new URL("byte-icon-192.png", publicDir)));
await sharp(Buffer.from(icon)).resize(512, 512).png().toFile(fileURLToPath(new URL("byte-icon-512.png", publicDir)));
await sharp(Buffer.from(icon)).resize(180, 180).png().toFile(fileURLToPath(new URL("../src/app/apple-icon.png", import.meta.url)));
console.log("Official SVG, animated SVG, favicon and app icons generated.");

if (process.argv.includes("--preview")) {
  const width = 1200;
  const height = 440;
  const frameCount = 50;
  const frames: Buffer[] = [];
  const blend = (from: number, to: number, amount: number) => from + (to - from) * amount;
  const easing = (x: number) => {
    const bezier = (t: number, a: number, b: number) => 3 * (1-t)**2*t*a + 3*(1-t)*t*t*b + t**3;
    let lo = 0, hi = 1;
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2;
      if (bezier(mid, .22, .24) < x) lo = mid; else hi = mid;
    }
    return bezier((lo + hi) / 2, .68, 1);
  };
  const inkChannels = [33, 26, 18];
  for (let frame = 0; frame < frameCount; frame++) {
    const millis = frame * 50;
    const pixels = BYTE_LOGO_PIXELS.map((pixel, index) => {
      const t = Math.max(0, Math.min(1, (millis - index * 24) / 1500));
      const dx = pixel.sourceX - pixel.x, dy = pixel.sourceY - pixel.y;
      const arcX = dx * .42, arcY = dy * .45 + (index < 3 ? -100 : 100);
      const turn = index % 2 === 0 ? -14 : 14;
      const stops = [[0,dx,dy,0,0],[.14,dx,dy,0,0],[.47,arcX,arcY,turn,1],[.78,7,-4,3,1],[.91,0,0,0,1],[1,0,0,0,1]];
      let segment = 0;
      while (segment < stops.length - 2 && t > stops[segment+1][0]) segment++;
      const a = stops[segment], b = stops[segment+1];
      const f = easing((t-a[0])/(b[0]-a[0]));
      const values = [1,2,3,4].map(k => blend(a[k],b[k],f));
      const rgb = [0,1,2].map(k => Math.round(blend(inkChannels[k],parseInt(pixel.color.slice(1+k*2,3+k*2),16),values[3])));
      return `<rect x="${pixel.x}" y="${pixel.y}" width="${BYTE_LOGO_PIXEL_SIZE}" height="${BYTE_LOGO_PIXEL_SIZE}" fill="rgb(${rgb.join(',')})" transform="translate(${values[0]} ${values[1]}) rotate(${values[2]} ${pixel.x+BYTE_LOGO_PIXEL_SIZE/2} ${pixel.y+BYTE_LOGO_PIXEL_SIZE/2})"/>`;
    }).join("");
    const content = BYTE_LOGO_PATHS.map(d => `<path d="${d}" fill="#211a12"/>`).join("") + pixels;
    const frameSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="-150 -150 2900 1063.333"><rect x="-150" y="-150" width="2900" height="1063.333" fill="#f6f0e1"/>${content}</svg>`;
    frames.push(await sharp(Buffer.from(frameSvg)).ensureAlpha().raw().toBuffer());
  }
  await sharp(Buffer.concat(frames), { raw: { width, height: height * frameCount, channels: 4, pageHeight: height } })
    .gif({ delay: 50, loop: 0 }).toFile(fileURLToPath(new URL("byte-logo-animation.gif", designDir)));
  console.log("Animated GIF preview generated.");
}
