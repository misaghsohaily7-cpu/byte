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
});
