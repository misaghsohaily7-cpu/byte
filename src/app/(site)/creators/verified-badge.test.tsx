/**
 * The public badge accurately describes the reviewed Instagram profile and
 * appears only when BYTE has reviewed the submitted profile evidence.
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

const creator = (isVerified: boolean, activityTier = "bronze"): CreatorPublic => ({
  id: "u1",
  name: "Chef Test",
  username: "chef_test",
  instagramHandle: "chef_test",
  instagramFollowers: 50000,
  bioFa: "سرآشپز",
  bioEn: "Chef",
  avatar: "/a.jpg",
  specialty: "cooking",
  isVerified,
  activityTier,
});

const render = (
  isVerified: boolean,
  tier?: "none" | "community_builder" | "top_creator" | "platform_ambassador",
  activityTier = "bronze",
) =>
  renderToString(
    <ContentProvider content={content}>
      <CreatorHero creator={creator(isVerified, activityTier)} recipeCount={3} tier={tier} />
    </ContentProvider>,
  ).replace(/<!-- -->/g, "");

describe("public Instagram review badge", () => {
  it("shows the specific reviewed account status when BYTE reviewed it", () => {
    expect(render(true)).toContain("حساب اینستاگرام بررسی‌شده توسط بایت");
  });
  it("does not imply review when the profile was not reviewed", () => {
    expect(render(false)).not.toContain("حساب اینستاگرام بررسی‌شده توسط بایت");
  });
});

describe("I7 — public referral tier badge", () => {
  it("25. shows the earned tier label; 'none' shows nothing", () => {
    expect(render(false, "community_builder")).toContain("سازندهٔ جامعه");
    expect(render(false, "platform_ambassador")).toContain("سفیر پلتفرم");
    expect(render(false, "none")).not.toContain("سازندهٔ جامعه");
    expect(render(false)).not.toContain("سازندهٔ برتر");
  });
});

describe("I8 — public activity tier badge", () => {
  it("14/15/16/17. Silver/Gold/Platinum show; Bronze does not", () => {
    expect(render(false, undefined, "silver")).toContain("نشان فعالیت: نقره‌ای");
    expect(render(false, undefined, "gold")).toContain("نشان فعالیت: طلایی");
    expect(render(false, undefined, "platinum")).toContain("نشان فعالیت: پلاتینیوم");
    expect(render(false, undefined, "bronze")).not.toContain("نشان فعالیت: برنزی");
  });
});
