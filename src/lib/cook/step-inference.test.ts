import { describe, expect, it } from "vitest";
import type { StepBlock } from "@/data/types";
import { enrichStepsForGuidedMode, inferStepModeStage, inferStepTiming } from "./step-inference";

describe("inferStepTiming", () => {
  it("extracts minute values, ranges, and Persian digits without touching temperatures", () => {
    expect(inferStepTiming({ text_en: "Boil an egg for 6 minutes and peel.", text_fa: "" })).toEqual({ timer_min: 6 });
    expect(inferStepTiming({ text_en: "Bake for 15-20 minutes until golden brown.", text_fa: "" })).toEqual({ timer_min: 18 });
    expect(inferStepTiming({ text_en: "", text_fa: "حدود ۵ تا ۷ دقیقه بپزید." })).toEqual({ timer_min: 6 });
    expect(inferStepTiming({ text_en: "Preheat oven to 375℉ / 190℃.", text_fa: "فر را روی ۱۹۰ درجه گرم کنید." })).toEqual({});
  });

  it("handles hours and short second intervals and preserves existing timers", () => {
    expect(inferStepTiming({ text_en: "Refrigerate for 1 hour before slicing.", text_fa: "" })).toEqual({ timer_min: 60 });
    expect(inferStepTiming({ text_en: "Steam for 45 seconds.", text_fa: "" })).toEqual({ duration_seconds: 45 });
    expect(inferStepTiming({ text_en: "Simmer for 20 minutes.", text_fa: "", timer_min: 12 })).toEqual({});
    expect(inferStepTiming({ text_en: "Sear for 90 seconds.", text_fa: "", duration_seconds: 30 })).toEqual({});
  });
});

describe("inferStepModeStage & enrichStepsForGuidedMode", () => {
  it("classifies stages per vertical mode and falls back sensibly", () => {
    expect(inferStepModeStage({ text_en: "Preheat oven to 200C.", text_fa: "" }, "bake", 0, 4)).toBe("preheat");
    expect(inferStepModeStage({ text_en: "Let the dough rise until doubled.", text_fa: "" }, "bake", 1, 4)).toBe("ferment");
    expect(inferStepModeStage({ text_en: "Bloom coffee grounds with 60g hot water.", text_fa: "" }, "brew", 0, 3)).toBe("bloom");
    expect(inferStepModeStage({ text_en: "Shake vigorously with ice and strain.", text_fa: "" }, "mix", 1, 3)).toBe("strain");
    expect(inferStepModeStage({ text_en: "Chop the onions finely.", text_fa: "" }, "cook", 0, 3)).toBe("prep");
    expect(inferStepModeStage({ text_en: "Do the thing.", text_fa: "", mode_stage: "heat" }, "cook", 0, 3)).toBe("heat");
  });

  it("enriches a full recipe step array and reports counts", () => {
    const steps: StepBlock[] = [
      { text_en: "Chop garlic and dice onions.", text_fa: "سیر و پیاز را خرد کنید." },
      { text_en: "Heat oil in a skillet and sauté for 5 minutes.", text_fa: "روغن را داغ کرده و ۵ دقیقه تفت دهید." },
      { text_en: "Serve warm with herbs.", text_fa: "گرم سرو کنید." },
    ];
    const result = enrichStepsForGuidedMode(steps, "cooking");
    expect(result.stagesAdded).toBe(3);
    expect(result.timersAdded).toBe(1);
    expect(result.steps.map((s) => s.mode_stage)).toEqual(["prep", "heat", "serve"]);
    expect(result.steps[1].timer_min).toBe(5);
  });
});
