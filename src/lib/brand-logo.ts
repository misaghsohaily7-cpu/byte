/** Official BYTE artwork: fixed outlines and six equal pixels cut from E. */
export const BYTE_LOGO_VIEWBOX = "-12 -12 2636 686";
export const BYTE_LOGO_PIXEL_SIZE = 65.5;
export const BYTE_LOGO_PATHS = [
  "M0 662V0H298Q405 0 467.5 48.5Q530 97 530 189Q530 238 507.5 273.5Q485 309 425 328V333Q489 349 519.5 392Q550 435 550 497Q550 582 497.5 622Q445 662 339 662ZM184 519H296Q328 519 345 503Q362 487 362 456Q362 425 345 408.5Q328 392 296 392H184ZM184 269H280Q311 269 328.5 253Q346 237 346 206Q346 174 328.5 158.5Q311 143 280 143H184Z",
  "M798 662V422L547 0H767L891 270L1014 0H1233L982 422V662Z",
  "M1393 662V144H1205V0H1765V144H1577V662Z",
  "M1823 662V0H2275V78.5H2209.5V144H2007V265H2183.5V330.5H2118V396H2007V519H2144V584.5H2275V662Z",
] as const;

export const BYTE_LOGO_PIXELS = [
  { id: "cooking", color: "#f47a38", x: 2390, y: 259.5, sourceX: 2209.5, sourceY: 78.5 },
  { id: "health", color: "#43a86b", x: 2467.5, y: 259.5, sourceX: 2183.5, sourceY: 265 },
  { id: "bakery", color: "#f6bd38", x: 2545, y: 259.5, sourceX: 2183.5, sourceY: 330.5 },
  { id: "pastry", color: "#e85d75", x: 2390, y: 337, sourceX: 2118, sourceY: 330.5 },
  { id: "coffee", color: "#9c633b", x: 2467.5, y: 337, sourceX: 2144, sourceY: 519 },
  { id: "drinks", color: "#2ba69b", x: 2545, y: 337, sourceX: 2209.5, sourceY: 519 },
] as const;

export function byteLogoPixelMotion(pixel: (typeof BYTE_LOGO_PIXELS)[number], index: number) {
  const dx = pixel.sourceX - pixel.x;
  const dy = pixel.sourceY - pixel.y;
  return {
    "--pixel-from-x": `${dx}px`,
    "--pixel-from-y": `${dy}px`,
    "--pixel-arc-x": `${dx * 0.42}px`,
    "--pixel-arc-y": `${dy * 0.45 + (index < 3 ? -100 : 100)}px`,
    "--pixel-turn": `${index % 2 === 0 ? -14 : 14}deg`,
    "--pixel-delay": `${index * 24}ms`,
    "--pixel-color": pixel.color,
  };
}
