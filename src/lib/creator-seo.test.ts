/**
 * creator-seo.test.ts (I3) — the OG/Twitter metadata + Person JSON-LD.
 */
import { describe, expect, it } from "vitest";

import { buildItemListJsonLd } from "./seo/jsonld";
import { buildCreatorMetadata, buildCreatorPersonJsonLd } from "./creator-seo";

const full = {
  name: "Chef Test",
  instagramHandle: "chef_test",
  bioFa: "سرآشپز و تولیدکننده محتوای غذایی",
  bioEn: "Chef and food content creator",
  avatar: "/uploads/avatar.jpg",
  specialtyName: "Cooking",
};

describe("I3 — buildCreatorMetadata", () => {
  it("9. produces title, canonical and OG/Twitter tags", () => {
    const m = buildCreatorMetadata(full);
    expect(m.title).toBe("Chef Test (@chef_test) | BYTE");
    expect(m.alternates?.canonical).toBe("/creators/chef_test");
    expect(m.openGraph?.url).toBe("/creators/chef_test");
    expect((m.openGraph as { type?: string })?.type).toBe("profile");
    expect((m.twitter as { card?: string })?.card).toBe("summary_large_image");
    expect((m.openGraph?.images as { url: string }[])[0].url).toBe("/uploads/avatar.jpg");
  });

  it("10. missing bio/avatar degrades gracefully", () => {
    const m = buildCreatorMetadata({
      name: null,
      instagramHandle: "anon",
      bioFa: null,
      bioEn: null,
      avatar: null,
    });
    expect(m.title).toBe("@anon (@anon) | BYTE");
    expect((m.openGraph as { images?: unknown }).images).toBeUndefined();
    expect((m.twitter as { images?: unknown }).images).toBeUndefined();
    expect(m.description).toContain("anon");
  });
});

describe("I3 — Person JSON-LD", () => {
  it("12. includes the Instagram sameAs link + knowsAbout", () => {
    const ld = buildCreatorPersonJsonLd(full);
    expect(ld["@type"]).toBe("Person");
    expect(ld.alternateName).toBe("@chef_test");
    expect(ld.sameAs).toEqual(["https://instagram.com/chef_test"]);
    expect(ld.knowsAbout).toEqual(["Cooking"]);
    expect(ld.image).toBe("https://byte.food/uploads/avatar.jpg");
  });

  it("14b. the JSON-LD serializes/parses without error", () => {
    const parsed = JSON.parse(JSON.stringify(buildCreatorPersonJsonLd(full)));
    expect(parsed["@context"]).toBe("https://schema.org");
  });
});

describe("I3 — ItemList JSON-LD", () => {
  it("13. enumerates every published recipe with absolute urls", () => {
    const ld = buildItemListJsonLd(
      [
        { name: "نان", url: "/recipes/nan", image: "/x.svg" },
        { name: "کوکو", url: "/recipes/kuku", image: "/y.svg" },
      ],
      "https://byte.food",
      { name: "BYTE — Recipes by Chef Test" },
    );
    expect(ld?.numberOfItems).toBe(2);
    const elements = ld?.itemListElement as { position: number; url: string }[];
    expect(elements[0].position).toBe(1);
    expect(elements[0].url).toBe("https://byte.food/recipes/nan");
    expect(elements[1].url).toBe("https://byte.food/recipes/kuku");
  });

  it("returns null when there are no recipes (no empty list emitted)", () => {
    expect(buildItemListJsonLd([], "https://byte.food")).toBeNull();
  });
});
