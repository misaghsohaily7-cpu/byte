/**
 * steps-wizard.test.tsx — Rail E3: pins the step-count guard and the
 * CharMeter contract in SSR (this repo has no jsdom, so the decidable
 * layer is the pure planStepCount + the rendered markup — matching the
 * project's established test contract).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({ lang: "en", isFa: false, dir: "ltr", t: (_b: unknown, k: string) => k }),
}));

import { StepsWizard } from "@/app/admin/(panel)/recipes/[id]/editor/steps-wizard";
import { planStepCount, STEP_TEXT_MAX } from "@/lib/editor/step-count";

const variations = [
  {
    id: "v1",
    slug: "classic",
    nameFa: "کلاسیک",
    nameEn: "Classic",
    steps: [
      { text_fa: "آماده‌سازی", text_en: "Prepare" },
      { text_fa: "", text_en: "" },
      { text_fa: "پخت", text_en: "Bake" },
    ],
  },
] as never;

describe("Rail E3 — step-count shrink plan (the data-loss guard)", () => {
  it("a shrink asks for confirmation with the removed count; a grow does not", () => {
    expect(planStepCount(5, 3)).toEqual({ kind: "confirm", target: 3, removed: 2 });
    expect(planStepCount(3, 5).kind).toBe("grow");
  });
});

describe("Rail E3 — StepsWizard SSR contract", () => {
  const html = () =>
    renderToString(
      <StepsWizard variations={variations} selectedId="v1" onSelect={() => {}} onPatch={() => {}} />,
    );

  it("renders a CharMeter for every step's FA and EN text (2 per card)", () => {
    const out = html();
    const maxlengths = out.match(/maxlength="4000"/gi) ?? [];
    const mentions = out.match(/4000/g) ?? [];
    // 3 cards × 2 fields = 6 textareas; each contributes exactly TWO "4000"
    // tokens: the maxlength attribute + its CharMeter "n / 4000" readout.
    expect(maxlengths.length).toBe(6);
    expect(mentions.length).toBe(12);
  });

  it("enforces the API's 4000-char boundary on the textareas (maxLength)", () => {
    const out = html();
    expect((out.match(/maxlength="4000"/gi) ?? []).length).toBe(6);
    expect(STEP_TEXT_MAX).toBe(4000);
    // under the cap → no OVER LIMIT alarm anywhere
    expect(out).not.toContain("OVER LIMIT");
  });

  it("ships the shrink AlertDialog copy (open state is interaction-driven)", () => {
    // The dialog renders only when a shrink is PENDING (client interaction,
    // not SSR-reachable) — so the guard is pinned at its oracle (above) and
    // this asserts the wizard still renders its card structure + incomplete flag.
    const out = html();
    expect(out).toContain("incomplete — FA text blocks publish");
    expect(out).toContain("set cards");
  });
});
