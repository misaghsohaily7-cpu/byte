/**
 * header-nav.test.ts (D4) — pure header rules: active-route matching, the
 * admin-square role matrix, the creator landing, and the drawer Escape intent.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { PRIMARY_NAV, adminHref, drawerEscapeIntent, getHeaderSubmenuItems, isNavActive, showAdminLink } from "./header-nav";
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
        orderVerticals(verticals).map((vertical) => `/worlds/${vertical.id}`),
      );
      expect(items.slice(1).map((item) => item.label)).toEqual(
        orderVerticals(verticals).map((vertical) => vertical.name_fa),
      );
      expect(items.slice(1).map((item) => item.children?.map((child) => child.href))).toEqual(
        orderVerticals(verticals).map((vertical) => {
          const encoded = encodeURIComponent(vertical.id);
          const preferred = key === "recipes"
            ? [`/recipes?vertical=${encoded}`, `/log?vertical=${encoded}`, `/shop?vertical=${encoded}`]
            : key === "articles"
              ? [`/log?vertical=${encoded}`, `/recipes?vertical=${encoded}`, `/shop?vertical=${encoded}`]
              : [`/shop?vertical=${encoded}`, `/recipes?vertical=${encoded}`, `/log?vertical=${encoded}`];
          return preferred;
        }),
      );
      expect(getHeaderSubmenuItems(key, false, verticals)[1].label).toBe("cooking-en");
    }
  });

  it("routes BYTE Club to the overview and membership section", () => {
    expect(getHeaderSubmenuItems("club", true, verticals).map((item) => item.href)).toEqual([
      "/club",
      "/club#membership",
    ]);
  });

  it("lists every calculator and marks unavailable tools without a dead route", () => {
    const items = getHeaderSubmenuItems("tools", true, verticals);
    expect(items).toHaveLength(7);
    expect(items.find((item) => item.key === "starter-feed")).toMatchObject({ href: null, status: "به‌زودی" });
    expect(items.find((item) => item.key === "pizza-dough")?.href).toBe("/tools/pizza-dough");
    expect(items.find((item) => item.key === "pasta-dough")?.calculatorIcon).toBe("wheat");
    expect(items.find((item) => item.key === "coffee-ratio")?.calculatorIcon).toBe("droplets");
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

  it("9. the breadcrumb strip is the dark band with a mustard current page", () => {
    expect(breadcrumbs).toContain("bg-ink-soft");
    expect(breadcrumbs).toContain("text-mustard");
    expect(breadcrumbs).toContain("font-bold text-mustard");
  });

  it("positions the sheet close key at the logical end, away from the RTL brand", () => {
    expect(sheet).toContain("absolute top-4 end-4");
    expect(sheet).not.toContain("absolute top-4 right-4");
    expect(sheet).toContain("hover:bg-mustard hover:text-ink-on-accent");
  });
});
