/**
 * header-nav.test.ts (D4) — pure header rules: active-route matching, the
 * admin-square role matrix, the creator landing, and the drawer Escape intent.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { PRIMARY_NAV, adminHref, drawerEscapeIntent, getFeaturedHeaderTools, getHeaderSubmenuItems, isNavActive, showAdminLink } from "./header-nav";
import { CALCULATORS } from "./tools/calculator-registry";
import { orderVerticals } from "./vertical-routes";

describe("D4 — isNavActive", () => {
  it("marks the primary routes (and their subsections)", () => {
    expect(isNavActive("recipes", "/recipes")).toBe(true);
    expect(isNavActive("recipes", "/recipes/barbari-bread")).toBe(true);
    expect(isNavActive("products", "/shop")).toBe(true);
    expect(isNavActive("products", "/shop/banneton")).toBe(true);
    expect(isNavActive("articles", "/log")).toBe(true);
    expect(isNavActive("articles", "/tags/wheat")).toBe(true);
    expect(isNavActive("club", "/club")).toBe(true);
    expect(isNavActive("tools", "/tools/dough")).toBe(true);
  });

  it("does not over-match", () => {
    expect(isNavActive("recipes", "/shopping")).toBe(false);
    expect(isNavActive("club", "/clubs")).toBe(false);
    expect(isNavActive("articles", "/login")).toBe(false);
  });

  it("covers every primary nav key", () => {
    for (const item of PRIMARY_NAV) expect(isNavActive(item.key, item.to)).toBe(true);
  });
});

describe("header dropdown destinations", () => {
  const verticals = ["cooking", "health", "bakery", "pastry", "coffee", "drinks"].map((id) => ({
    id,
    name_fa: `${id}-fa`,
    name_en: `${id}-en`,
    color: "mustard" as const,
    tagline_fa: "",
    tagline_en: "",
  }));

  it("shows all six verticals under recipes, articles, and products in both locales", () => {
    for (const [key, base] of [["recipes", "/recipes"], ["articles", "/log"], ["products", "/shop"]] as const) {
      const items = getHeaderSubmenuItems(key, true, verticals);
      expect(items).toHaveLength(7);
      expect(items[0].href).toBe(base);
      expect(items.slice(1).map((item) => item.href)).toEqual(
        orderVerticals(verticals).map((vertical) => `${base}?vertical=${vertical.id}`),
      );
      expect(items.slice(1).map((item) => item.label)).toEqual(
        orderVerticals(verticals).map((vertical) => vertical.name_fa),
      );
      expect(getHeaderSubmenuItems(key, false, verticals)[1].label).toBe("cooking-en");
    }
  });

  it("curates 8 featured live tools for the compact desktop header popover", () => {
    const tools = getFeaturedHeaderTools(true);
    expect(tools).toHaveLength(8);
    expect(tools.every((item) => item.href?.startsWith("/tools/"))).toBe(true);
    expect(tools.find((item) => item.key === "pizza-dough")?.href).toBe("/tools/pizza-dough");
    expect(tools.find((item) => item.key === "coffee-ratio")?.href).toBe("/tools/coffee-ratio");
    expect(tools.find((item) => item.key === "production-workshop")?.status).toBe("PRO");
  });

  it("routes BYTE Club to the overview and membership section", () => {
    expect(getHeaderSubmenuItems("club", true, verticals).map((item) => item.href)).toEqual([
      "/club",
      "/club#membership",
    ]);
  });

  it("lists every calculator and marks unavailable tools without a dead route", () => {
    const items = getHeaderSubmenuItems("tools", true, verticals);
    expect(items.filter((item) => item.calculatorIcon)).toHaveLength(CALCULATORS.length);
    expect(items.find((item) => item.key === "pizza-dough")?.href).toBe("/tools/pizza-dough");
    expect(items.find((item) => item.key === "pasta-dough")?.calculatorIcon).toBe("wheat");
    expect(items.find((item) => item.key === "coffee-ratio")?.calculatorIcon).toBe("droplets");
    expect(items.find((item) => item.key === "production-workshop")?.href).toBe("/tools/production");
  });
});

describe("D4 — admin square role matrix", () => {
  it("8. shows for staff roles AND creators, hides for plain users/anonymous", () => {
    expect(showAdminLink({ role: "admin" })).toBe(true);
    expect(showAdminLink({ role: "editor" })).toBe(true);
    expect(showAdminLink({ role: "staff" })).toBe(true);
    expect(showAdminLink({ role: "user", isCreator: true })).toBe(true);
    expect(showAdminLink({ role: "user" })).toBe(false);
    expect(showAdminLink({ role: "user", isCreator: false })).toBe(false);
    expect(showAdminLink(null)).toBe(false);
    expect(showAdminLink(undefined)).toBe(false);
  });

  it("routes creators to the creator studio, staff to /admin", () => {
    expect(adminHref({ role: "editor" })).toBe("/admin");
    expect(adminHref({ role: "admin" })).toBe("/admin");
    expect(adminHref({ role: "user", isCreator: true })).toBe("/admin/creator");
  });
});

describe("D4 — drawer Escape intent", () => {
  it("10. Escape closes; other keys do not", () => {
    expect(drawerEscapeIntent("Escape")).toBe("close");
    expect(drawerEscapeIntent("Enter")).toBeNull();
    expect(drawerEscapeIntent("ArrowDown")).toBeNull();
  });
});

describe("D4 — drawer static contract", () => {
  const drawer = fs.readFileSync(
    path.join(process.cwd(), "src/components/layout/mobile-drawer.tsx"),
    "utf8",
  );
  const breadcrumbs = fs.readFileSync(
    path.join(process.cwd(), "src/components/layout/breadcrumbs.tsx"),
    "utf8",
  );
  const globalStyles = fs.readFileSync(
    path.join(process.cwd(), "src/app/globals.css"),
    "utf8",
  );
  const sheet = fs.readFileSync(
    path.join(process.cwd(), "src/components/ui/sheet.tsx"),
    "utf8",
  );

  it("3. the drawer is a Radix Sheet with the warm BYTE panel and line icons", () => {
    expect(drawer).toContain("SheetContent");
    expect(drawer).toContain("border-2 border-ink bg-cream");
    expect(drawer).toContain("aria-label");
    expect(drawer).toContain("bg-mustard shadow-none");
    expect(drawer).toContain("<ByteIcon name={NAV_ICONS[item.key]}");
  });

  it("9. the breadcrumb uses theme-safe dark-rail tokens and a mustard current page", () => {
    expect(breadcrumbs).toContain("byte-breadcrumb");
    expect(breadcrumbs).toContain("text-mustard");
    expect(breadcrumbs).toContain("font-bold text-mustard");
    expect(globalStyles).toMatch(/\.byte-breadcrumb \{\s*background-color: var\(--color-breadcrumb-bg\);\s*color: var\(--color-breadcrumb-text\);/);
    expect(globalStyles).toContain("--color-breadcrumb-bg: #211a12;");
    expect(globalStyles).toContain("--color-breadcrumb-text: #fffdf6;");
    expect(globalStyles).toContain("--color-breadcrumb-bg: #29241f;");
    expect(globalStyles).toContain("--color-breadcrumb-text: #efe6d8;");
  });

  it("positions the sheet close key at the logical end, away from the RTL brand", () => {
    expect(sheet).toContain("absolute top-4 end-4");
    expect(sheet).not.toContain("absolute top-4 right-4");
    expect(sheet).toContain("hover:bg-mustard hover:text-ink-on-accent");
  });
});
