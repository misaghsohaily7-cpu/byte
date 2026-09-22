import { describe, expect, it } from "vitest";

import { ontologyPatch } from "./taxonomy";

/**
 * REG1c — the relation shapes the two write paths need are DIFFERENT, and the
 * bug was exactly this: the create path spread the update shape. Prisma
 * accepts `set` on UPDATE but requires `connect` on CREATE; the pin below is
 * the whole contract (the 500 repro was a POST carrying `verticalIds`).
 * These are pure shape assertions — no DB contact.
 */
describe("REG1c — ontologyPatch relation shape per write path", () => {
  const onto = {
    defaultGroupJson: { bakery: "FLOURS" },
    verticalConnect: [{ id: "bakery" }],
    allergenConnect: [{ id: "wheat" }],
  };

  it("CREATE emits connect — set would throw on a create", () => {
    const p = ontologyPatch(onto, "create");
    expect(p.verticals).toEqual({ connect: [{ id: "bakery" }] });
    expect(p.tags).toEqual({ connect: [{ id: "wheat" }] });
    // scalar fields ride along untouched
    expect(p.defaultGroupJson).toEqual({ bakery: "FLOURS" });
  });

  it("UPDATE emits set — a wholesale replace of the world list", () => {
    const p = ontologyPatch(onto, "update");
    expect(p.verticals).toEqual({ set: [{ id: "bakery" }] });
    expect(p.tags).toEqual({ set: [{ id: "wheat" }] });
  });

  it("default mode is update — pre-REG1c call sites keep their shape", () => {
    expect(ontologyPatch(onto).verticals).toEqual({ set: [{ id: "bakery" }] });
  });

  it("an empty connect array is legal on create (a sandbox row joins no world)", () => {
    const p = ontologyPatch({ verticalConnect: [], allergenConnect: [] }, "create");
    expect(p.verticals).toEqual({ connect: [] });
  });

  it("no resolved relations → no relation keys in the patch", () => {
    expect(ontologyPatch({})).toEqual({});
  });

  /* UI2 — allergens and dietary are FACETS of the one tag m2m; the merge is
   * what keeps saving one facet from silently dropping the other. */
  it("UI2 — allergens + dietary MERGE into the one tag relation", () => {
    const p = ontologyPatch(
      { allergenConnect: [{ id: "wheat" }], dietaryConnect: [{ id: "vegan" }] },
      "update",
    );
    expect(p.tags).toEqual({ set: [{ id: "wheat" }, { id: "vegan" }] });
  });

  it("UI2 — a dietary-only payload still writes tags (allergens untouched by absence)", () => {
    const p = ontologyPatch({ dietaryConnect: [{ id: "vegan" }] }, "create");
    expect(p.tags).toEqual({ connect: [{ id: "vegan" }] });
  });

  it("UI2 — clearing allergens keeps dietary: [] + dietary is not a wipe", () => {
    const p = ontologyPatch({ allergenConnect: [], dietaryConnect: [{ id: "halal" }] });
    expect(p.tags).toEqual({ set: [{ id: "halal" }] });
  });

  it("UI2 — allergen-only payloads are unchanged (no dietary key)", () => {
    expect(ontologyPatch({ allergenConnect: [{ id: "milk" }] }).tags).toEqual({
      set: [{ id: "milk" }],
    });
  });
});
