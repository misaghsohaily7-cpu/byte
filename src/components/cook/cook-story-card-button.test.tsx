import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  CookStoryCardButton,
  STORY_CARD_HEIGHT,
  STORY_CARD_WIDTH,
  STORY_PALETTE,
  renderStoryCardCanvas,
  storyCardFileName,
  storyCardHeadline,
  verticalBadgeLabel,
  wrapCanvasLines,
} from "./cook-story-card-button";

const clean = (html: string) => html.replace(/<!-- -->/g, "");

const sampleRecipe = {
  slug: "barbari-classic",
  title_fa: "نان بربری سنتی",
  title_en: "Classic Barbari Bread",
  vertical: "bakery",
};

const sampleVariation = {
  slug: "overnight-cold",
  name_fa: "تخمیر سرد شبانه",
  name_en: "Overnight Cold Ferment",
};

function createMockCanvas() {
  const texts: string[] = [];
  const fills: string[] = [];
  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];

  let currentFill = "";
  const ctx = {
    get fillStyle() {
      return currentFill;
    },
    set fillStyle(val: string) {
      currentFill = val;
      fills.push(val);
    },
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
    direction: "ltr" as CanvasDirection,
    fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
      rects.push({ x, y, w, h });
    }),
    strokeRect: vi.fn(),
    fillText: vi.fn((text: string) => {
      texts.push(text);
    }),
    measureText: vi.fn((text: string) => ({ width: text.length * 18 })),
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  } as unknown as HTMLCanvasElement;

  return { canvas, ctx, texts, fills, rects };
}

describe("CookStoryCardButton — SSR & story card generator", () => {
  it("renders Persian and English button labels cleanly in SSR", () => {
    const faHtml = clean(
      renderToString(
        <CookStoryCardButton
          recipe={sampleRecipe}
          variation={sampleVariation}
          note="۵ دقیقه بیشتر پختم"
          isFa
          buttonBase="pressable"
        />,
      ),
    );
    expect(faHtml).toContain("کارت استوری");
    expect(faHtml).toContain('aria-label="ساخت و اشتراک کارت استوری ۹:۱۶"');
    expect(faHtml).toContain("pressable");

    const enHtml = clean(
      renderToString(
        <CookStoryCardButton
          recipe={sampleRecipe}
          variation={sampleVariation}
          isFa={false}
          buttonBase="pressable"
        />,
      ),
    );
    expect(enHtml).toContain("Story card");
    expect(enHtml).toContain('aria-label="Create and share 9:16 story card"');
  });

  it("pins 9:16 canvas dimensions, BYTE palette, file naming, and bilingual helpers", () => {
    expect(STORY_CARD_WIDTH).toBe(1080);
    expect(STORY_CARD_HEIGHT).toBe(1920);
    expect(STORY_PALETTE).toEqual({
      ink: "#211a12",
      cream: "#f8f4ec",
      mustard: "#eab032",
      brand: "#d94a34",
      leaf: "#257a4c",
    });

    expect(storyCardFileName("Barbari Classic!")).toBe("byte-story-barbari-classic.png");
    expect(storyCardFileName("   ")).toBe("byte-story-recipe.png");

    expect(storyCardHeadline(true)).toBe("پختمش با بایت!");
    expect(storyCardHeadline(false)).toBe("Cooked with BYTE!");

    expect(verticalBadgeLabel("bakery", true)).toBe("نانوایی و خمیر");
    expect(verticalBadgeLabel("bakery", false)).toBe("BAKERY");
    expect(verticalBadgeLabel("ferments", false)).toBe("FERMENTS");
  });

  it("wraps long text cleanly and truncates with ellipsis at maxLines", () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapCanvasLines(
      measure,
      "Sourdough country loaf with toasted sesame and olive oil crust",
      180,
      2,
    );
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    expect(wrapCanvasLines(measure, "   ", 180, 3)).toEqual([]);
  });

  it("draws a complete 1080×1920 Persian story card with personal note and byte.food footer", () => {
    const { canvas, texts, fills, rects } = createMockCanvas();
    renderStoryCardCanvas(canvas, {
      slug: sampleRecipe.slug,
      recipeTitle: sampleRecipe.title_fa,
      variationName: sampleVariation.name_fa,
      vertical: sampleRecipe.vertical,
      note: "روی سنگ پختم، ترد و معطر شد",
      isFa: true,
    });

    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1920);
    expect(rects.length).toBeGreaterThan(50);

    for (const color of Object.values(STORY_PALETTE)) {
      expect(fills).toContain(color);
    }

    const combined = texts.join(" ");
    expect(combined).toContain("پختمش با بایت!");
    expect(combined).toContain(sampleRecipe.title_fa);
    expect(combined).toContain(sampleVariation.name_fa);
    expect(combined).toContain("نانوایی و خمیر");
    expect(combined).toContain("روی سنگ پختم، ترد و معطر شد");
    expect(combined).toContain("byte.food");
  });

  it("draws an English story card with fallback stamp when personal note is omitted", () => {
    const { canvas, texts } = createMockCanvas();
    renderStoryCardCanvas(canvas, {
      slug: sampleRecipe.slug,
      recipeTitle: sampleRecipe.title_en,
      variationName: sampleVariation.name_en,
      vertical: "coffee",
      isFa: false,
    });

    const combined = texts.join(" ");
    expect(combined).toContain("Cooked with BYTE!");
    expect(combined).toContain(sampleRecipe.title_en);
    expect(combined).toContain(sampleVariation.name_en);
    expect(combined).toContain("COFFEE");
    expect(combined).toContain("EVERY STEP COMPLETED");
    expect(combined).toContain("byte.food");
  });
});
