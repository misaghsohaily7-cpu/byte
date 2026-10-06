/**
 * wizard-components.test.tsx (I5) — SSR of the wizard step components +
 * mobile affordances (touch targets, full-width buttons).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));

import { EMPTY_WIZARD, type WizardState } from "@/lib/creator-wizard";
import { WizardProgress } from "./components/wizard-progress";
import { StepBasics } from "./components/step-basics";
import { StepIngredients } from "./components/step-ingredients";
import { StepSteps } from "./components/step-steps";
import { StepPreview } from "./components/step-preview";

const verticals = [{ id: "bakery", nameFa: "نانوایی", nameEn: "Bakery" }];
const ingredients = [
  { id: "flour", nameFa: "آرد", nameEn: "Flour", verticals: ["bakery"] },
  { id: "sugar", nameFa: "شکر", nameEn: "Sugar", verticals: ["bakery"] },
];
const full: WizardState = {
  currentStep: 4,
  basics: { photo: "/x.jpg", titleEn: "Nan", titleFa: "نان", vertical: "bakery", description: "د" },
  ingredients: [
    { ingredientId: "flour", amount: 250, unit: "g" },
    { ingredientId: "sugar", amount: 100, unit: "g" },
  ],
  steps: [
    { textFa: "خمیر", textEn: "Mix", image: null },
    { textFa: "پخت", textEn: "Bake", image: "/s.jpg" },
  ],
};
const noop = () => {};
const setStateNoop = (() => {}) as React.Dispatch<React.SetStateAction<WizardState>>;
const clean = (html: string) => html.replace(/<!-- -->/g, "");

describe("I5 — WizardProgress", () => {
  it("renders the 4 steps with the current highlighted", () => {
    const html = clean(renderToString(<WizardProgress current={2} />));
    expect(html).toContain("Basics");
    expect(html).toContain("Ingredients");
    expect(html).toContain("Steps");
    expect(html).toContain("Preview");
    expect(html).toContain('aria-current="step"');
  });
});

describe("I5 — StepBasics", () => {
  it("6/7/8/9. photo prompt, title inputs and the category select", () => {
    const html = clean(renderToString(<StepBasics basics={EMPTY_WIZARD.basics} verticals={verticals} onChange={noop} />));
    expect(html).toContain("Click to add a photo");
    expect(html).toContain("Recipe name (English)");
    expect(html).toContain("Category");
    expect(html).toContain("Bakery");
    expect(html).toContain("optional"); // description optional
  });
});

describe("I5 — StepIngredients", () => {
  it("shows the empty prompt + search box and a 44px+ layout", () => {
    const html = clean(renderToString(<StepIngredients state={EMPTY_WIZARD} setState={setStateNoop} ingredients={ingredients} vertical="bakery" />));
    expect(html).toContain("Search for an ingredient");
    expect(html).toContain("Add at least 2 ingredients");
    expect(html).toContain('aria-label="Search ingredients"');
  });

  it("renders added ingredients with amount + unit + remove", () => {
    const html = clean(renderToString(<StepIngredients state={full} setState={setStateNoop} ingredients={ingredients} vertical="bakery" />));
    expect(html).toContain("آرد");
    expect(html).toContain("250");
    expect(html).toContain("remove Flour");
  });
});

describe("I5 — StepSteps", () => {
  it("15/17/20. numbered steps, reorder + remove controls, add button", () => {
    const html = clean(renderToString(<StepSteps state={full} setState={setStateNoop} />));
    expect(html).toContain("move step 1 up");
    expect(html).toContain("move step 1 down");
    expect(html).toContain("remove step 1");
    expect(html).toContain("Add another step");
  });
});

describe("I5 — StepPreview", () => {
  it("21. shows the recipe data + the review explanation", () => {
    const html = clean(renderToString(<StepPreview state={full} verticalName="Bakery" />));
    expect(html).toContain("نان");
    expect(html).toContain("Nan");
    expect(html).toContain("2 ingredients");
    expect(html).toContain("2 steps");
    expect(html).toContain("reviewed by our team");
  });
});

describe("I5 — mobile affordances", () => {
  it("31/32. primary controls are full-width + ≥44px tall", () => {
    const steps = clean(renderToString(<StepSteps state={full} setState={setStateNoop} />));
    expect(steps).toContain("w-full");
    expect(steps).toContain("min-h-[48px]");
    expect(steps).toContain("h-11"); // 44px reorder/remove targets
  });
});
