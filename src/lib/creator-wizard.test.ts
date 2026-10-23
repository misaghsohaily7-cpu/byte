/**
 * creator-wizard.test.ts (I5) — the pure wizard: navigation, validation,
 * list edits, persistence and the submit payload.
 */
import { describe, expect, it } from "vitest";

import {
  addIngredient,
  addStep,
  canAdvance,
  clampStep,
  EMPTY_WIZARD,
  moveStep,
  parseWizard,
  removeIngredient,
  removeStep,
  serializeWizard,
  slugFromTitle,
  stepComplete,
  toSubmitPayload,
  updateIngredient,
  updateStep,
  type WizardState,
} from "./creator-wizard";

const complete: WizardState = {
  currentStep: 3,
  basics: { photo: "/x.jpg", titleEn: "Nan", titleFa: "نان", vertical: "bakery", description: "", servings: 4, secondaryVerticalIds: [] },
  ingredients: [
    { ingredientId: "flour", amount: 250, unit: "g" },
    { ingredientId: "water", amount: 160, unit: "ml" },
  ],
  steps: [
    { textFa: "خمیر", textEn: "Mix", image: null },
    { textFa: "پخت", textEn: "Bake", image: "/s.jpg" },
  ],
};

describe("I5 — navigation", () => {
  it("1. initializes at step 1", () => {
    expect(EMPTY_WIZARD.currentStep).toBe(1);
  });
  it("2. clampStep keeps next/back within 1..4", () => {
    expect(clampStep(0)).toBe(1);
    expect(clampStep(5)).toBe(4);
    expect(clampStep(2.4)).toBe(2);
  });
  it("3. cannot advance without required fields", () => {
    expect(canAdvance(EMPTY_WIZARD)).toBe(false); // no photo/titles/vertical
    expect(canAdvance(complete)).toBe(true);
  });
});

describe("I5 — persistence", () => {
  it("4/5. serializes and restores; malformed → EMPTY", () => {
    const raw = serializeWizard(complete);
    expect(parseWizard(raw)).toEqual(complete);
    expect(parseWizard(null)).toEqual(EMPTY_WIZARD);
    expect(parseWizard("{not json")).toEqual(EMPTY_WIZARD);
    const partial = parseWizard(JSON.stringify({ basics: { titleEn: "x" } }));
    expect(partial.basics.titleEn).toBe("x");
    expect(partial.basics.photo).toBeNull();
    expect(partial.ingredients).toEqual([]);
  });
});

describe("I5 — step 1 basics", () => {
  it("6/7/8. photo, titles and vertical are all required", () => {
    expect(stepComplete({ ...EMPTY_WIZARD, basics: { ...EMPTY_WIZARD.basics, photo: "/x.jpg" } }, 1)).toBe(false);
    expect(stepComplete({ ...EMPTY_WIZARD, basics: { ...EMPTY_WIZARD.basics, photo: "/x.jpg", titleEn: "N", titleFa: "ن", vertical: "bakery" } }, 1)).toBe(true);
  });
  it("9. description stays optional", () => {
    expect(stepComplete(complete, 1)).toBe(true); // complete.description === ""
  });
});

describe("I5 — step 2 ingredients", () => {
  it("11/12/13. add / remove / update + amount validation", () => {
    let s = addIngredient(EMPTY_WIZARD, { ingredientId: "flour", amount: 100, unit: "g" });
    expect(s.ingredients).toHaveLength(1);
    s = updateIngredient(s, 0, { amount: 0 });
    expect(s.ingredients[0].amount).toBe(0);
    s = removeIngredient(s, 0);
    expect(s.ingredients).toHaveLength(0);
  });
  it("14. requires at least 2 complete ingredients", () => {
    const one = { ...EMPTY_WIZARD, ingredients: [{ ingredientId: "a", amount: 1, unit: "g" }] };
    expect(stepComplete(one, 2)).toBe(false);
    expect(stepComplete(complete, 2)).toBe(true);
    expect(stepComplete({ ...complete, ingredients: [{ ingredientId: "a", amount: 0, unit: "g" }, { ingredientId: "b", amount: 1, unit: "g" }] }, 2)).toBe(false);
  });
});

describe("I5 — step 3 steps", () => {
  it("15/16/17. add / remove / reorder", () => {
    let s = addStep(EMPTY_WIZARD);
    expect(s.steps).toHaveLength(EMPTY_WIZARD.steps.length + 1);
    const moved = moveStep(complete, 0, 1);
    expect(moved.steps.map((x) => x.textFa)).toEqual(["پخت", "خمیر"]);
    expect(moveStep(complete, 0, -1)).toEqual(complete); // out of range no-op
    s = removeStep(complete, 0);
    expect(s.steps).toHaveLength(1);
  });
  it("18/19. FA text required; image optional", () => {
    expect(stepComplete(complete, 3)).toBe(true);
    expect(stepComplete({ ...complete, steps: [{ textFa: "", textEn: "x", image: null }, { textFa: "y", textEn: "", image: null }] }, 3)).toBe(false);
    expect(updateStep(complete, 0, { image: "/p.jpg" }).steps[0].image).toBe("/p.jpg");
  });
  it("20. requires at least 2 steps", () => {
    expect(stepComplete({ ...complete, steps: [complete.steps[0]] }, 3)).toBe(false);
  });
});

describe("I5 — submit payload", () => {
  it("keeps the selected serving count and deduplicates secondary worlds", () => {
    const state = { ...complete, basics: { ...complete.basics, servings: 6, secondaryVerticalIds: ["cooking", "cooking", "bakery"] } };
    expect(toSubmitPayload(state).servings).toBe(6);
    expect(toSubmitPayload(state).secondaryVerticalIds).toEqual(["cooking"]);
    expect(stepComplete({ ...state, basics: { ...state.basics, servings: 0 } }, 1)).toBe(false);
  });
  it("21/24. builds the payload (slug, image, step images; no client approvalStatus)", () => {
    const p = toSubmitPayload(complete);
    expect(p).toEqual({
      servings: 4,
      secondaryVerticalIds: [],
      titleFa: "نان",
      titleEn: "Nan",
      verticalId: "bakery",
      slug: "nan",
      descriptionFa: "",
      descriptionEn: "",
      image: "/x.jpg",
      ingredients: [
        { ingredientId: "flour", amount: 250, unit: "g" },
        { ingredientId: "water", amount: 160, unit: "ml" },
      ],
      steps: [
        { text_fa: "خمیر", text_en: "Mix" },
        { text_fa: "پخت", text_en: "Bake", image: "/s.jpg" },
      ],
    });
    expect(slugFromTitle("Kuku Sabzi!")).toBe("kuku-sabzi");
  });
});
