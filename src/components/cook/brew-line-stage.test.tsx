import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildBrewStageModel } from "@/lib/cook/brew-stage";
import { BrewLineStage } from "./brew-line-stage";

describe("BrewLineStage SSR", () => {
  const model = buildBrewStageModel({
    recipe: {
      slug: "v60-classic",
      title_en: "Classic V60",
      title_fa: "دم‌آوری V60",
      category: "coffee",
      tags: ["pour-over"],
      brew_params: {
        temp_c: 93,
        ratio_label: "1:16",
        grind_fa: "متوسط رو به ریز",
        grind_en: "Medium-fine",
      },
    },
    step: { text_en: "Pour 100g gently in circles", text_fa: "۱۰۰ گرم آب را دایره‌ای بریزید", mode_stage: "pour" },
    waterAdded: 100,
    cumulativeWaterG: 150,
    totalWaterG: 300,
    timerRunning: true,
  });

  it("renders technical line-art SVG schematic and localized telemetry in FA and EN", () => {
    const htmlFa = renderToString(<BrewLineStage model={model} isFa />);
    expect(htmlFa).toContain("data-brew-stage");
    expect(htmlFa).toContain('data-brew-method="v60"');
    expect(htmlFa).toContain('data-brew-phase="pour"');
    expect(htmlFa).toContain("<svg");
    expect(htmlFa).toContain("BREW.V60");
    expect(htmlFa).toContain("۹۳°C");
    expect(htmlFa).toContain("+۱۰۰g");

    const htmlEn = renderToString(<BrewLineStage model={model} isFa={false} />);
    expect(htmlEn).toContain("93°C");
    expect(htmlEn).toContain("Medium-fine");
    expect(htmlEn).toContain("1:16");
  });
});
