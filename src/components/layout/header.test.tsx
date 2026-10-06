/**
 * header.test.tsx — Rail D4: SSR contract for the DARK retro header.
 * No jsdom: interaction is represented by accessible controls; this pins the
 * dark tokens, the vertical-aware active underline, the 40px cream-bordered
 * icon squares with their mustard hard offset, the EN chip, the admin square
 * role rule, and the anti-glassmorphism constraint.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/recipes",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "authenticated", data: { user: { role: "user", email: "u@test.byte" } } }),
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: false,
    lang: "en",
    toggle: vi.fn(),
    t: (_block: unknown, key: string) =>
      ({
        menu_open: "Open menu",
        recipes: "Recipes",
        products: "Shop",
        articles: "Log",
        tools: "Tools",
        search: "Search",
        switch_lang: "Change language",
        home: "Home",
      })[key] ?? key,
  }),
}));
vi.mock("@/context/favorites-context", () => ({ useFavorites: () => ({ count: 3 }) }));
vi.mock("@/data/client", () => ({
  UI: {
    header: {
      menu_open: "Open menu",
      recipes: "Recipes",
      products: "Shop",
      articles: "Log",
      tools: "Tools",
      search: "Search",
      switch_lang: "Change language",
      home: "Home",
    },
    club: { title_en: "BYTE CLUB", title_fa: "بایت کلاب" },
    search: { placeholder_en: "Search…", placeholder_fa: "جستجو…", input_aria: "Search" },
    favorites: { label: "Favorites" },
    auth: { signin_aria: "Sign in", signin_short: "Sign in" },
  },
}));
vi.mock("@/components/layout/mobile-drawer", () => ({ MobileDrawer: () => null }));
vi.mock("@/components/layout/cart-link", () => ({
  CartLink: ({ className }: { className?: string }) => (
    <a href="/cart" aria-label="Cart (2)" className={className}>Cart</a>
  ),
}));
vi.mock("@/components/layout/account-menu", () => ({ AccountMenu: () => null }));
vi.mock("@/components/brand/byte-wordmark", () => ({ ByteWordmark: () => <span>BYTE.</span> }));
vi.mock("@/components/theme-switch", () => ({ ThemeSwitch: () => <button type="button">Theme</button> }));

import { Header } from "./header";

const html = (account: Parameters<typeof Header>[0]["account"] = null) =>
  renderToString(<Header account={account} />).replace(/<!-- -->/g, "");

describe("D4 — dark retro header SSR", () => {
  it("5. sticky, dark ink bar with the double-line base and 2xl shell", () => {
    const output = html();
    expect(output).toContain("sticky top-0 z-50");
    expect(output).toContain("bg-ink");
    expect(output).toContain("border-b-2 border-ink");
    expect(output).toContain("h-16");
    expect(output).toContain("max-w-6xl");
    expect(output).toContain("2xl:max-w-[1280px]");
    expect(output).toContain("shadow-[0_3px_0_0_var(--color-ink)]"); // double-line motif
  });

  it("1. renders the Persian nav labels and marks the active route", () => {
    const output = html();
    for (const label of ["Recipes", "Shop", "Log", "BYTE CLUB", "Tools"]) {
      expect(output).toContain(label);
    }
    expect(output).toContain('aria-current="page"');
    expect(output).toContain("border-[var(--vertical-primary)]");
  });

  it("2. icon squares: 40px cream-border + mustard hard offset, labelled", () => {
    const output = html();
    expect(output).toContain("size-10");
    expect(output).toContain("border-cream/70");
    expect(output).toContain("shadow-[3px_3px_0_0_var(--vertical-primary)]");
    expect(output).toContain('aria-label="Search"');
    expect(output).toContain('aria-label="Cart (2)"');
    expect(output).toContain('aria-label="Change language"');
  });

  it("7. the EN chip renders the CURRENT locale and is labelled", () => {
    const output = html();
    expect(output).toContain('aria-label="Change language"');
    expect(output).toMatch(/aria-label="Change language"[^>]*>EN</);
  });

  it("8. no admin square for a plain user (role matrix)", () => {
    expect(html({ role: "user", isPartner: false, email: "u@test.byte" })).not.toContain('aria-label="Admin panel"');
  });

  it("8b. the admin square renders for an editor AND for a creator", () => {
    expect(html({ role: "editor", isPartner: false, email: "e@test.byte" })).toContain('aria-label="Admin panel"');
    expect(html({ role: "user", isPartner: false, email: "c@test.byte", isCreator: true })).toContain('aria-label="Admin panel"');
  });

  it("6. no glassmorphism/over-rounding anywhere in the header", () => {
    const output = html({ role: "editor", isPartner: false, email: "e@test.byte" });
    expect(output).not.toContain("backdrop-blur");
    expect(output).not.toContain("rounded-2xl");
    expect(output).not.toContain("rounded-lg");
  });

  it("3. the mobile drawer trigger is present with aria-expanded", () => {
    const output = html();
    expect(output).toContain('aria-label="Open menu"');
    expect(output).toContain('aria-expanded="false"');
  });
});
