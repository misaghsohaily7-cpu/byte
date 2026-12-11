import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CookPixelStage } from "@/components/cook/cook-pixel-stage";
import {
  COOK_PIXEL_SCENE_IDS,
  COOK_PIXEL_SCENES,
  extractStepCues,
  inferCookPixelScene,
  resolveCookPixelScene,
  type CookPixelSceneId,
} from "@/lib/cook/pixel-scene";

describe("Cook Mode pixel step scenes", () => {
  it("classifies Persian and English cooking/baking/brewing/mixing steps into matching pixel scenes", () => {
    const cases: Array<{
      text_fa?: string;
      text_en?: string;
      mode: "cook" | "bake" | "brew" | "mix";
      expected: CookPixelSceneId;
    }> = [
      { text_fa: "پیازها را نگینی خرد کنید", mode: "cook", expected: "chop" },
      { text_fa: "خمیر را ۱۰ دقیقه ورز دهید تا یکدست شود", mode: "bake", expected: "knead" },
      { text_en: "Let dough ferment until doubled in size", mode: "bake", expected: "ferment" },
      { text_fa: "خمیر را با وردنه روی کاغذ پهن کنید", mode: "bake", expected: "shape" },
      { text_fa: "فر را از قبل گرم کنید", mode: "bake", expected: "preheat" },
      { text_en: "Bake on the center rack until golden brown", mode: "bake", expected: "bake" },
      { text_fa: "آب را به جوش بیاورید و با شعله ملایم بپزد", mode: "cook", expected: "boil" },
      { text_fa: "مواد را در تابه با کمی روغن تفت دهید", mode: "cook", expected: "fry" },
      { text_en: "Grill over hot coals until lightly charred", mode: "cook", expected: "grill" },
      { text_fa: "روی حرارت بخارپز کنید", mode: "cook", expected: "steam" },
      { text_fa: "سفیده تخم‌مرغ را با همزن بزنید تا پف کند", mode: "bake", expected: "whisk" },
      { text_fa: "مواد را آرام هم بزنید تا یکنواخت شود", mode: "cook", expected: "stir" },
      { text_fa: "در پایان کمی نمک و فلفل اضافه کنید", mode: "cook", expected: "season" },
      { text_fa: "آرد و شکر را با ترازو وزن کنید", mode: "bake", expected: "measure" },
      { text_fa: "مرحله بلوم قهوه به مدت ۴۰ ثانیه", mode: "brew", expected: "bloom" },
      { text_en: "Pour hot water slowly in a spiral", mode: "brew", expected: "pour" },
      { text_fa: "اجازه دهید ۴ دقیقه دم بکشد", mode: "brew", expected: "steep" },
      { text_fa: "مواد را داخل شیکر بریزید و تکان دهید", mode: "mix", expected: "shake" },
      { text_fa: "داخل مخلوط‌کن پوره کنید تا نرم شود", mode: "mix", expected: "blend" },
      { text_fa: "نوشیدنی را از صافی عبور دهید", mode: "mix", expected: "strain" },
      { text_fa: "به مدت ۱ ساعت در یخچال خنک شود", mode: "cook", expected: "chill" },
      { text_fa: "در بشقاب بکشید و با سبزی تازه سرو کنید", mode: "cook", expected: "serve" },
    ];

    for (const item of cases) {
      const resolved = resolveCookPixelScene(
        { text_fa: item.text_fa ?? "", text_en: item.text_en ?? "" },
        item.mode,
      );
      expect(resolved.id).toBe(item.expected);
    }
  });

  it("falls back cleanly to resolved stage and mode defaults when text has no action cue", () => {
    expect(
      resolveCookPixelScene({ text_fa: "گام اول", text_en: "Step one" }, "bake", "ferment").id,
    ).toBe("ferment");
    expect(
      resolveCookPixelScene({ text_fa: "گام دوم", text_en: "Step two" }, "brew").id,
    ).toBe("pour");
  });

  it("prioritizes an explicit admin pixel_scene choice over automatic inference", () => {
    const step = {
      text_fa: "پیاز را خرد کنید",
      text_en: "Chop the onions",
      pixel_scene: "steam" as const,
    };
    expect(resolveCookPixelScene(step, "cook").id).toBe("steam");
    expect(inferCookPixelScene(step, "cook").id).toBe("chop");
  });

  it("renders all 22 animated pixel-art SVG dioramas cleanly in SSR", () => {
    expect(COOK_PIXEL_SCENE_IDS).toHaveLength(22);
    for (const id of COOK_PIXEL_SCENE_IDS) {
      const stageHtml = renderToString(
        createElement(CookPixelStage, {
          scene: COOK_PIXEL_SCENES[id],
          isFa: true,
          variant: "stage",
          timerRunning: id === "boil",
        }),
      );
      expect(stageHtml).toContain('viewBox="0 0 40 24"');
      expect(stageHtml).toContain('shape-rendering="crispEdges"');
      expect(stageHtml).toContain(COOK_PIXEL_SCENES[id].codeTag);

      const compactHtml = renderToString(
        createElement(CookPixelStage, {
          sceneId: id,
          isFa: false,
          variant: "compact",
        }),
      );
      expect(compactHtml).toContain('viewBox="0 0 40 24"');
    }
  });

  it("extracts smart temperature, stove heat level, and visual doneness cues and renders step ingredient chips", () => {
    const cues = extractStepCues({
      text_fa: "پیاز را در دمای ۱۸۰°C و شعله ملایم تفت دهید تا طلایی شود.",
      text_en: "Sauté at 180°C over low heat until golden.",
    });
    expect(cues).toMatchObject({
      temperatureLabel: "180°C",
      heatLevel: "low",
      donenessFa: "تا طلایی شدن",
      donenessEn: "Until golden",
    });

    const html = renderToString(
      createElement(CookPixelStage, {
        scene: COOK_PIXEL_SCENES.fry,
        isFa: true,
        variant: "stage",
        cues,
        stepIngredients: [
          { index: 0, name: "پیاز", amountText: "100 گرم", iconId: "onion", checked: false },
          { index: 1, name: "کره", amountText: "30 گرم", iconId: "butter", checked: true },
        ],
        onToggleIngredient: () => {},
      }),
    );

    expect(html).toContain('data-heat="low"');
    expect(html).toContain("۱۸۰°C");
    expect(html).toContain("شعله ملایم");
    expect(html).toContain("تا طلایی شدن");
    expect(html).toContain("مواد این مرحله:");
    expect(html).toContain("پیاز");
    expect(html).toContain("کره");
  });
});
