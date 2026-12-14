"use client";

import { useState } from "react";
import { ImageDown, Loader2 } from "lucide-react";

import type { RecipeFamily } from "@/data/types";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export const STORY_CARD_WIDTH = 1080;
export const STORY_CARD_HEIGHT = 1920;

export const STORY_PALETTE = {
  ink: "#211a12",
  cream: "#f8f4ec",
  mustard: "#eab032",
  brand: "#d94a34",
  leaf: "#257a4c",
} as const;

export interface StoryCardPayload {
  slug: string;
  recipeTitle: string;
  variationName: string;
  vertical: string;
  note?: string;
  isFa: boolean;
}

const VERTICAL_LABELS: Record<string, { fa: string; en: string }> = {
  bakery: { fa: "نانوایی و خمیر", en: "BAKERY" },
  pastry: { fa: "قنادی و شیرینی", en: "PASTRY" },
  cooking: { fa: "آشپزی", en: "COOKING" },
  health: { fa: "تغذیه و سلامت", en: "HEALTH" },
  coffee: { fa: "قهوه و دم‌آوری", en: "COFFEE" },
  drinks: { fa: "نوشیدنی", en: "DRINKS" },
};

/**
 * Pixel-art "BYTE bite" emblem (11×11 grid).
 * Characters map to STORY_PALETTE colors; "." is transparent.
 * The top-right notch represents BYTE's signature pixel bite with flying crumbs.
 */
const PIXEL_BITE_MATRIX = [
  "..KKKKK....",
  ".KMMMMMK..B",
  "KMMCCMMK...",
  "KMC..CMK.G.",
  "KMCCCCMKK..",
  "KMMBBMMMK..",
  "KMBBBBMKK..",
  "KMMBBMMK...",
  "KMMMMMMK...",
  ".KMMMMK....",
  "..KKKK.....",
] as const;

const PIXEL_COLOR_MAP: Record<string, string> = {
  K: STORY_PALETTE.ink,
  M: STORY_PALETTE.mustard,
  C: STORY_PALETTE.cream,
  B: STORY_PALETTE.brand,
  G: STORY_PALETTE.leaf,
};

export function storyCardFileName(slug: string): string {
  const safe = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `byte-story-${safe || "recipe"}.png`;
}

export function storyCardHeadline(isFa: boolean): string {
  return isFa ? "پختمش با بایت!" : "Cooked with BYTE!";
}

export function verticalBadgeLabel(vertical: string, isFa: boolean): string {
  const key = vertical.trim().toLowerCase();
  const known = VERTICAL_LABELS[key];
  if (known) return isFa ? known.fa : known.en;
  if (!key) return isFa ? "آشپزخانه بایت" : "BYTE KITCHEN";
  return isFa ? vertical.trim() : key.toUpperCase();
}

export function wrapCanvasLines(
  measureText: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized || maxLines <= 0) return [];

  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";

  const pushTruncated = (value: string) => {
    let trimmed = value.trim();
    while (trimmed.length > 1 && measureText(`${trimmed}…`) > maxWidth) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    lines.push(`${trimmed}…`);
  };

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (measureText(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (!current) {
      if (lines.length === maxLines - 1) {
        pushTruncated(word);
        return lines;
      }
      let chunk = word;
      while (chunk.length > 1 && measureText(chunk) > maxWidth) {
        chunk = chunk.slice(0, -1);
      }
      lines.push(chunk);
      const remainder = word.slice(chunk.length);
      current = remainder;
      continue;
    }

    if (lines.length === maxLines - 1) {
      pushTruncated(`${current} ${word}`);
      return lines;
    }

    lines.push(current);
    current = word;
  }

  if (current) {
    if (lines.length >= maxLines) {
      const last = lines.pop() ?? "";
      pushTruncated(`${last} ${current}`);
    } else if (measureText(current) > maxWidth) {
      pushTruncated(current);
    } else {
      lines.push(current);
    }
  }

  return lines.slice(0, maxLines);
}

function drawBrutalBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    fill: string;
    stroke?: string;
    borderWidth?: number;
    shadowOffset?: number;
    shadowColor?: string;
  },
) {
  const borderWidth = options.borderWidth ?? 6;
  const shadowOffset = options.shadowOffset ?? 12;
  const stroke = options.stroke ?? STORY_PALETTE.ink;
  const shadowColor = options.shadowColor ?? STORY_PALETTE.ink;

  if (shadowOffset > 0) {
    ctx.fillStyle = shadowColor;
    ctx.fillRect(x + shadowOffset, y + shadowOffset, w, h);
  }
  ctx.fillStyle = options.fill;
  ctx.fillRect(x, y, w, h);
  if (borderWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = borderWidth;
    ctx.strokeRect(
      x + borderWidth / 2,
      y + borderWidth / 2,
      w - borderWidth,
      h - borderWidth,
    );
  }
}

function drawPixelBiteMotif(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  pixelSize: number,
) {
  for (let row = 0; row < PIXEL_BITE_MATRIX.length; row += 1) {
    const line = PIXEL_BITE_MATRIX[row];
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      const color = PIXEL_COLOR_MAP[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(originX + col * pixelSize),
        Math.round(originY + row * pixelSize),
        pixelSize,
        pixelSize,
      );
    }
  }
}

export function renderStoryCardCanvas(
  canvas: HTMLCanvasElement,
  payload: StoryCardPayload,
): void {
  canvas.width = STORY_CARD_WIDTH;
  canvas.height = STORY_CARD_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("canvas_context_unavailable");
  }

  const { ink, cream, mustard, brand, leaf } = STORY_PALETTE;
  const isFa = payload.isFa;
  const sansFont = isFa
    ? '"Estedad", "Vazirmatn", system-ui, -apple-system, sans-serif'
    : 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // 1. Warm cream canvas backdrop + subtle retro pixel grid
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, STORY_CARD_WIDTH, STORY_CARD_HEIGHT);

  ctx.fillStyle = "rgba(33, 26, 18, 0.065)";
  for (let gx = 36; gx < STORY_CARD_WIDTH; gx += 48) {
    for (let gy = 36; gy < STORY_CARD_HEIGHT; gy += 48) {
      ctx.fillRect(gx, gy, 5, 5);
    }
  }

  // Decorative corner pixel accents
  const cornerPixels = [
    { x: 48, y: 184, size: 16, color: mustard },
    { x: 72, y: 184, size: 16, color: brand },
    { x: 48, y: 208, size: 16, color: leaf },
    { x: 1000, y: 1676, size: 16, color: mustard },
    { x: 976, y: 1676, size: 16, color: brand },
    { x: 1000, y: 1652, size: 16, color: leaf },
  ];
  for (const px of cornerPixels) {
    ctx.fillStyle = px.color;
    ctx.fillRect(px.x, px.y, px.size, px.size);
  }

  // 2. Top retro status header bar
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, STORY_CARD_WIDTH, 136);
  ctx.fillStyle = mustard;
  ctx.fillRect(0, 136, STORY_CARD_WIDTH, 10);

  ctx.textBaseline = "middle";
  ctx.direction = "ltr";
  ctx.textAlign = "left";
  ctx.fillStyle = mustard;
  ctx.font = `900 34px ${monoFont}`;
  ctx.fillText("BYTE // COOK.MODE", 64, 68);

  // Top-right 3-square retro window chrome controls
  const dotColors = [brand, mustard, leaf];
  dotColors.forEach((color, idx) => {
    const dx = STORY_CARD_WIDTH - 64 - (3 - idx) * 44 + 14;
    ctx.fillStyle = color;
    ctx.fillRect(dx, 54, 28, 28);
    ctx.strokeStyle = cream;
    ctx.lineWidth = 3;
    ctx.strokeRect(dx, 54, 28, 28);
  });

  // 3. Main neobrutalist card frame
  const cardX = 76;
  const cardY = 236;
  const cardW = STORY_CARD_WIDTH - cardX * 2;
  const cardH = 1388;

  drawBrutalBox(ctx, cardX, cardY, cardW, cardH, {
    fill: cream,
    stroke: ink,
    borderWidth: 8,
    shadowOffset: 20,
    shadowColor: ink,
  });

  // Top mustard ribbon inside the main card
  ctx.fillStyle = mustard;
  ctx.fillRect(cardX + 8, cardY + 8, cardW - 16, 118);
  ctx.fillStyle = ink;
  ctx.fillRect(cardX + 8, cardY + 126, cardW - 16, 6);

  // Vertical tag chip inside the mustard ribbon
  const verticalText = verticalBadgeLabel(payload.vertical, isFa);
  ctx.font = `800 32px ${isFa ? sansFont : monoFont}`;
  const verticalWidth = Math.min(cardW - 120, Math.max(220, ctx.measureText(verticalText).width + 76));
  const verticalX = Math.round((STORY_CARD_WIDTH - verticalWidth) / 2);
  const verticalY = cardY + 34;

  drawBrutalBox(ctx, verticalX, verticalY, verticalWidth, 66, {
    fill: leaf,
    stroke: ink,
    borderWidth: 5,
    shadowOffset: 7,
    shadowColor: ink,
  });

  ctx.direction = isFa ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = cream;
  ctx.fillText(verticalText, STORY_CARD_WIDTH / 2, verticalY + 34);

  // 4. Decorative pixel-bite motif centerpiece
  const pixelSize = 18;
  const motifW = PIXEL_BITE_MATRIX[0].length * pixelSize;
  const motifX = Math.round((STORY_CARD_WIDTH - motifW) / 2);
  const motifY = cardY + 186;

  drawBrutalBox(ctx, STORY_CARD_WIDTH / 2 - 148, motifY - 24, 296, 246, {
    fill: "#fffdf8",
    stroke: ink,
    borderWidth: 6,
    shadowOffset: 10,
    shadowColor: ink,
  });
  drawPixelBiteMotif(ctx, motifX, motifY, pixelSize);

  // 5. Bilingual celebration headline badge
  const headline = storyCardHeadline(isFa);
  const badgeY = motifY + 266;
  const badgeW = 680;
  const badgeH = 98;
  const badgeX = Math.round((STORY_CARD_WIDTH - badgeW) / 2);

  drawBrutalBox(ctx, badgeX, badgeY, badgeW, badgeH, {
    fill: brand,
    stroke: ink,
    borderWidth: 6,
    shadowOffset: 10,
    shadowColor: ink,
  });

  ctx.direction = isFa ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = cream;
  ctx.font = `900 48px ${sansFont}`;
  ctx.fillText(headline, STORY_CARD_WIDTH / 2, badgeY + badgeH / 2 + 2);

  // 6. Recipe title (up to 3 wrapped lines)
  ctx.direction = isFa ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  ctx.font = `900 66px ${sansFont}`;

  const titleMaxWidth = cardW - 112;
  const titleLines = wrapCanvasLines(
    (line) => ctx.measureText(line).width,
    payload.recipeTitle || (isFa ? "دستور بایت" : "BYTE Recipe"),
    titleMaxWidth,
    3,
  );
  let cursorY = badgeY + badgeH + 92;
  const titleLineHeight = 86;
  for (const line of titleLines) {
    ctx.fillText(line, STORY_CARD_WIDTH / 2, cursorY);
    cursorY += titleLineHeight;
  }

  // 7. Variation name chip
  const variationText = payload.variationName.trim();
  if (variationText) {
    ctx.font = `700 36px ${sansFont}`;
    const varLines = wrapCanvasLines(
      (line) => ctx.measureText(line).width,
      variationText,
      cardW - 180,
      2,
    );
    const varBoxW = Math.min(
      cardW - 120,
      Math.max(300, Math.max(...varLines.map((l) => ctx.measureText(l).width)) + 88),
    );
    const varBoxH = varLines.length > 1 ? 116 : 74;
    const varBoxX = Math.round((STORY_CARD_WIDTH - varBoxW) / 2);
    const varBoxY = cursorY + 10;

    drawBrutalBox(ctx, varBoxX, varBoxY, varBoxW, varBoxH, {
      fill: mustard,
      stroke: ink,
      borderWidth: 5,
      shadowOffset: 8,
      shadowColor: ink,
    });

    ctx.fillStyle = ink;
    if (varLines.length === 1) {
      ctx.fillText(varLines[0], STORY_CARD_WIDTH / 2, varBoxY + varBoxH / 2 + 1);
    } else {
      ctx.fillText(varLines[0], STORY_CARD_WIDTH / 2, varBoxY + 38);
      ctx.fillText(varLines[1], STORY_CARD_WIDTH / 2, varBoxY + 82);
    }
    cursorY = varBoxY + varBoxH + 54;
  } else {
    cursorY += 32;
  }

  // 8. Optional personal cook note box (or retro kitchen stamp when empty)
  const trimmedNote = payload.note?.trim() ?? "";
  const noteBoxX = cardX + 56;
  const noteBoxW = cardW - 112;
  const bottomLimitY = cardY + cardH - 52;
  const noteBoxY = Math.min(cursorY + 6, bottomLimitY - 240);
  const noteBoxH = Math.max(190, Math.min(286, bottomLimitY - noteBoxY));

  if (trimmedNote) {
    drawBrutalBox(ctx, noteBoxX, noteBoxY, noteBoxW, noteBoxH, {
      fill: "#fffdf8",
      stroke: ink,
      borderWidth: 5,
      shadowOffset: 9,
      shadowColor: ink,
    });

    // Small header strip on the note box
    ctx.fillStyle = ink;
    ctx.fillRect(noteBoxX + 5, noteBoxY + 5, noteBoxW - 10, 48);
    ctx.direction = isFa ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.fillStyle = mustard;
    ctx.font = `800 24px ${isFa ? sansFont : monoFont}`;
    ctx.fillText(
      isFa ? "یادداشت شخصی این پخت" : "PERSONAL COOK NOTE",
      STORY_CARD_WIDTH / 2,
      noteBoxY + 30,
    );

    ctx.fillStyle = ink;
    ctx.font = `600 34px ${sansFont}`;
    const noteLines = wrapCanvasLines(
      (line) => ctx.measureText(line).width,
      `«${trimmedNote}»`,
      noteBoxW - 72,
      3,
    );
    const noteStartY = noteBoxY + 96 + (3 - noteLines.length) * 16;
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, STORY_CARD_WIDTH / 2, noteStartY + idx * 52);
    });
  } else {
    drawBrutalBox(ctx, noteBoxX, noteBoxY + 26, noteBoxW, 152, {
      fill: "#fffdf8",
      stroke: ink,
      borderWidth: 5,
      shadowOffset: 9,
      shadowColor: ink,
    });

    ctx.direction = isFa ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.fillStyle = leaf;
    ctx.font = `800 32px ${isFa ? sansFont : monoFont}`;
    ctx.fillText(
      isFa ? "✓ تمام مراحل با دقت اجرا شد" : "✓ EVERY STEP COMPLETED",
      STORY_CARD_WIDTH / 2,
      noteBoxY + 82,
    );
    ctx.fillStyle = ink;
    ctx.font = `700 26px ${monoFont}`;
    ctx.direction = "ltr";
    ctx.fillText("HOMEMADE · PRECISION KITCHEN", STORY_CARD_WIDTH / 2, noteBoxY + 132);
  }

  // 9. Footer branding bar (byte.food)
  const footerY = STORY_CARD_HEIGHT - 216;
  ctx.fillStyle = brand;
  ctx.fillRect(0, footerY - 12, STORY_CARD_WIDTH, 12);
  ctx.fillStyle = ink;
  ctx.fillRect(0, footerY, STORY_CARD_WIDTH, 216);

  // Small pixel bite icon in footer
  drawPixelBiteMotif(ctx, 76, footerY + 60, 8);

  ctx.direction = "ltr";
  ctx.textAlign = "left";
  ctx.fillStyle = cream;
  ctx.font = `900 58px ${monoFont}`;
  ctx.fillText("byte.food", 192, footerY + 88);

  ctx.direction = isFa ? "rtl" : "ltr";
  ctx.textAlign = isFa ? "right" : "left";
  ctx.fillStyle = mustard;
  ctx.font = `700 28px ${sansFont}`;
  ctx.fillText(
    isFa ? "دستورهای دقیق، ابزارهای آشپزخانه و تجربهٔ خانگی" : "PRECISION RECIPES · KITCHEN TOOLS",
    isFa ? STORY_CARD_WIDTH - 76 : 192,
    footerY + 148,
  );
}

export async function generateStoryCardBlob(payload: StoryCardPayload): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("document_unavailable");
  }
  try {
    if ("fonts" in document && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 400)),
      ]);
    }
  } catch {
    // Font readiness is best-effort; fallback fonts still draw cleanly.
  }

  const canvas = document.createElement("canvas");
  renderStoryCardCanvas(canvas, payload);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("canvas_to_blob_failed"));
    }, "image/png");
  });
}

function triggerPngDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface CookStoryCardButtonProps {
  recipe: Pick<RecipeFamily, "slug" | "title_fa" | "title_en" | "vertical">;
  variation: Pick<RecipeFamily["variations"][number], "slug" | "name_fa" | "name_en">;
  note?: string;
  isFa: boolean;
  buttonBase: string;
  className?: string;
}

export function CookStoryCardButton({
  recipe,
  variation,
  note,
  isFa,
  buttonBase,
  className,
}: CookStoryCardButtonProps) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleGenerateAndShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const recipeTitle = isFa ? recipe.title_fa : recipe.title_en;
      const variationName = isFa ? variation.name_fa : variation.name_en;
      const blob = await generateStoryCardBlob({
        slug: recipe.slug,
        recipeTitle,
        variationName,
        vertical: recipe.vertical,
        note,
        isFa,
      });

      const fileName = storyCardFileName(recipe.slug);
      const shareTitle = `${storyCardHeadline(isFa)} · ${recipeTitle}`;

      let shared = false;
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof File === "function"
      ) {
        const file = new File([blob], fileName, { type: "image/png" });
        const canShareFile =
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [file] });

        if (canShareFile) {
          try {
            await navigator.share({ files: [file], title: shareTitle });
            shared = true;
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              return;
            }
            // Fall through to clean PNG download if native share rejects the file.
          }
        }
      }

      if (!shared) {
        triggerPngDownload(blob, fileName);
        toast({
          title: isFa ? "کارت استوری آماده و دانلود شد!" : "Story card downloaded!",
          description: isFa
            ? "تصویر ۹:۱۶ برای اشتراک در استوری اینستاگرام و تلگرام ذخیره شد."
            : "9:16 PNG saved — ready for Instagram Stories or Telegram.",
        });
      }
    } catch {
      toast({
        title: isFa ? "ساخت کارت استوری انجام نشد" : "Could not create story card",
        description: isFa
          ? "دوباره تلاش کنید یا پیوند دستور را به اشتراک بگذارید."
          : "Try again or share the recipe link instead.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleGenerateAndShare}
      disabled={busy}
      aria-busy={busy || undefined}
      aria-label={isFa ? "ساخت و اشتراک کارت استوری ۹:۱۶" : "Create and share 9:16 story card"}
      className={cn(
        buttonBase,
        "min-h-11 bg-mustard px-3.5 text-xs text-ink-on-accent hover:bg-mustard/90",
        className,
      )}
    >
      {busy ? (
        <Loader2 size={15} className="animate-spin" aria-hidden />
      ) : (
        <ImageDown size={15} aria-hidden />
      )}
      {busy
        ? isFa
          ? "در حال ساخت کارت…"
          : "Creating card…"
        : isFa
          ? "کارت استوری"
          : "Story card"}
    </button>
  );
}
