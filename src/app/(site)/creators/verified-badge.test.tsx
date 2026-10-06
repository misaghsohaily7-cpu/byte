/**
 * verified-badge.test.tsx (I6) — the public "Verified Creator" badge shows
 * only for admin-verified (Level 3) creators.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({ lang: "fa" as const, isFa: true, dir: "rtl" as const, t: (_b: string, k: string) => k }),
}));

import { ContentProvider } from "@/data/client";
import { CreatorHero } from "./[handle]/components/creator-hero";
import type { CreatorPublic } from "./[handle]/creator-types";

const content = {
  verticals: [{ id: "cooking", color: "cooking", name_fa: "آشپزی", name_en: "Cooking" }],
  ingredients: [],
  tags: [],
  recipes: [],
  articles: [],
  products: [],
} as never;

const creator = (isVerified: boolean): CreatorPublic => ({
  id: "u1",
  name: "Chef Test",
  instagramHandle: "chef_test",
  instagramFollowers: 50000,
  bioFa: "سرآشپز",
  bioEn: "Chef",
  avatar: "/a.jpg",
  specialty: "cooking",
  isVerified,
});

const render = (isVerified: boolean, tier?: "none" | "community_builder" | "top_creator" | "platform_ambassador") =>
  renderToString(
    <ContentProvider content={content}>
      <CreatorHero creator={creator(isVerified)} recipeCount={3} tier={tier} />
    </ContentProvider>,
  ).replace(/<!-- -->/g, "");

describe("I6 — public Verified Creator badge", () => {
  it("17. shows the badge for an admin-verified creator", () => {
    expect(render(true)).toContain("Verified Creator");
  });
  it("18. no badge for Level 1/2 (isVerified=false)", () => {
    expect(render(false)).not.toContain("Verified Creator");
  });
});

describe("I7 — public referral tier badge", () => {
  it("25. shows the earned tier label; 'none' shows nothing", () => {
    expect(render(false, "community_builder")).toContain("Community Builder");
    expect(render(false, "platform_ambassador")).toContain("Platform Ambassador");
    expect(render(false, "none")).not.toContain("Community Builder");
    expect(render(false)).not.toContain("Top Creator");
  });
});
