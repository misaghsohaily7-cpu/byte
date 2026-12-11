import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ isFa: true, dir: "rtl" as "rtl" | "ltr" }));

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({ ...state }),
  useOptionalLanguage: () => ({
    ...state,
    lang: state.isFa ? "fa" : "en",
    toggle: () => {},
    setLang: () => {},
  }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/partner/products" }));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...props }, children),
}));

import { PartnerNav } from "./partner-nav";

function render(status: string | null = "approved") {
  return renderToStaticMarkup(<PartnerNav slug="sample-partner" status={status} />);
}

describe("PartnerNav language and layout", () => {
  beforeEach(() => {
    state.isFa = true;
    state.dir = "rtl";
  });

  it("uses Persian labels and RTL direction when Persian is selected", () => {
    const html = render();
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("پنل همکار");
    expect(html).toContain("داشبورد");
    expect(html).toContain("سفارش‌ها");
    expect(html).toContain("محصولات من");
    expect(html).toContain("دستورهای من");
    expect(html).toContain("خروج");
    expect(html).toContain("پروفایل عمومی");
    expect(html).not.toContain("My Products");
  });

  it("uses English labels and LTR direction when English is selected", () => {
    state.isFa = false;
    state.dir = "ltr";
    const html = render();
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("PARTNER.SYS");
    expect(html).toContain("Dashboard");
    expect(html).toContain("Orders");
    expect(html).toContain("My Products");
    expect(html).toContain("My Recipes");
    expect(html).toContain("Sign out");
    expect(html).toContain("Public profile");
    expect(html).not.toContain("محصولات من");
  });

  it("keeps the public profile link limited to approved partners", () => {
    expect(render("pending")).not.toContain("/partners/sample-partner");
  });
});
