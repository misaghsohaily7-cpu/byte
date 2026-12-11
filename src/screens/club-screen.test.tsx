import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PlanView } from "@/lib/repositories/members";
import type { ClubFeaturePolicy } from "@/lib/club-policy";
import { CALCULATORS } from "@/lib/tools/calculator-registry";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "unauthenticated", data: null }),
}));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: true,
    lang: "fa",
    t: (block: Record<string, string>, key: string) =>
      block?.[`${key}_fa`] ?? block?.[key] ?? key,
  }),
}));

vi.mock("@/data/client", async () => {
  const actual = await vi.importActual<typeof import("@/data/client")>("@/data/client");
  return {
    ...actual,
    useContent: () => ({
      getVertical: () => undefined,
    }),
  };
});

import {
  ClubScreen,
  computeYearlySavingsPercent,
  formatClubFromSlug,
} from "./club-screen";
import { ToolsScreen } from "./tools-screen";

const makePlan = (overrides: Partial<PlanView>): PlanView => ({
  id: "plan-1",
  slug: "club-monthly",
  nameFa: "آزمایشگاه بایت",
  nameEn: "BYTE LAB",
  descriptionFa: "توضیح پلن",
  descriptionEn: "Plan description",
  badgeFa: null,
  badgeEn: null,
  interval: "monthly",
  accessLevel: "club",
  priceAmount: 190_000,
  currency: "IRT",
  featuresFa: ["ابزار پیشرفته"],
  featuresEn: ["Advanced tools"],
  isActive: true,
  sortOrder: 0,
  canPurchase: true,
  saleBlockReason: null,
  ...overrides,
});

describe("Phase 3 subscription & tools conversion funnel", () => {
  it("computes accurate yearly savings percentage and ignores invalid/low savings", () => {
    const monthly = makePlan({ id: "m", interval: "monthly", priceAmount: 200_000 });
    const yearly = makePlan({ id: "y", slug: "club-yearly", interval: "yearly", priceAmount: 1_800_000 });
    expect(computeYearlySavingsPercent([monthly, yearly])).toBe(25);

    const noSavingsYearly = makePlan({ id: "y2", interval: "yearly", priceAmount: 2_380_000 });
    expect(computeYearlySavingsPercent([monthly, noSavingsYearly])).toBeNull();
    expect(computeYearlySavingsPercent([monthly])).toBeNull();
  });

  it("validates ?from= attribution slugs safely", () => {
    expect(formatClubFromSlug("sourdough/classic")).toBe("sourdough/classic");
    expect(formatClubFromSlug("tools")).toBe("tools");
    expect(formatClubFromSlug("https://evil.com")).toBeNull();
    expect(formatClubFromSlug("javascript:alert(1)")).toBeNull();
    expect(formatClubFromSlug("../secrets")).toBeNull();
    expect(formatClubFromSlug("")).toBeNull();
  });

  it("renders ?from= banner, yearly savings badge, 3-tier comparison table, and FAQ items in ClubScreen", () => {
    const plans: PlanView[] = [
      makePlan({ id: "m", slug: "club-monthly", interval: "monthly", priceAmount: 200_000 }),
      makePlan({ id: "y", slug: "club-yearly", interval: "yearly", priceAmount: 1_800_000 }),
    ];

    const html = renderToString(
      <ClubScreen plans={plans} initialFromSlug="sourdough-loaf" />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("sourdough-loaf");
    expect(html).toContain("برای باز کردن دسترسی کامل به محتوای انتخاب‌شده");
    expect(html).toContain("صرفه‌جویی ۲۵٪");
    expect(html).toContain("<table");
    expect(html).toContain("مقایسه کامل امکانات سطح‌ها");
    expect(html).toContain("پرسش‌های متداول درباره عضویت");
    expect(html).toContain("<details");
  });

  it("renders tier filter pills and membership unlock banner in ToolsScreen when member tools are locked", () => {
    const toolPolicies: Record<string, ClubFeaturePolicy> = {};
    for (const calc of CALCULATORS) {
      toolPolicies[calc.slug] = {
        status: "active",
        minAccessLevel: calc.slug === "bread-scaler" ? "club" : "public",
        showInHub: true,
        showOnRecipe: true,
        usageEnabled: true,
        lockMessageFa: "",
        lockMessageEn: "",
        ctaFa: "بایت کلاب",
        ctaEn: "BYTE LAB",
      };
    }

    const html = renderToString(
      <ToolsScreen
        toolPolicies={toolPolicies}
        featurePolicies={{
          "production-workbench": {
            status: "active",
            minAccessLevel: "pro",
            showInHub: true,
            showOnRecipe: true,
            usageEnabled: true,
            lockMessageFa: "",
            lockMessageEn: "",
            ctaFa: "",
            ctaEn: "",
          },
        }}
        accessLevel="public"
      />,
    ).replace(/<!-- -->/g, "");

    expect(html).toContain("همه ابزارها");
    expect(html).toContain("رایگان");
    expect(html).toContain("ویژه اعضا");
    expect(html).toContain("ابزار تخصصی دیگر با عضویت باز می‌شود");
    expect(html).toContain('href="/club?from=tools"');
  });
});
