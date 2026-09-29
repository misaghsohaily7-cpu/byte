/**
 * header.test.tsx — Rail F6: SSR contract for the modern site header.
 * The app intentionally has no jsdom dependency, so interaction mechanics
 * (click-to-open) are represented by accessible controls; this pins the
 * rendered destinations, the sharp hard-shadow BYTE tokens, theme-aware
 * states, shared Button usage, expandable-search controls and mobile menu
 * affordance.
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

vi.mock("next-auth/react", () => ({ useSession: () => ({ status: "unauthenticated", data: null }) }));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: false,
    lang: "en",
    toggle: vi.fn(),
    t: (_block: unknown, key: string) => ({
      menu_open: "Open menu",
      recipes: "Recipes",
      products: "Shop",
      articles: "Log",
      tools: "Tools",
      search: "Search",
      switch_lang: "Change language",
    }[key] ?? key),
  }),
}));
vi.mock("@/context/favorites-context", () => ({ useFavorites: () => ({ count: 2 }) }));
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
      toggle_to_fa: "FA",
      toggle_to_en: "EN",
    },
    club: { title_en: "BYTE CLUB", title_fa: "بایت کلاب" },
    search: { placeholder_en: "Search…", placeholder_fa: "جستجو…", input_aria: "Search" },
    favorites: { label: "Favorites" },
    auth: { signin_aria: "Sign in", signin_short: "Sign in" },
  },
}));
vi.mock("@/components/layout/mobile-drawer", () => ({ MobileDrawer: () => null }));
vi.mock("@/components/layout/cart-link", () => ({ CartLink: () => <a href="/cart" aria-label="Cart">Cart</a> }));
vi.mock("@/components/layout/account-menu", () => ({ AccountMenu: () => null, AccountQuickChip: () => null }));
vi.mock("@/components/brand/byte-wordmark", () => ({ ByteWordmark: () => <span>BYTE.</span> }));
vi.mock("@/components/theme-switch", () => ({ ThemeSwitch: () => <button type="button">Theme</button> }));

import { Header } from "./header";

describe("Rail F6 — responsive site header SSR contract", () => {
  const html = () => renderToString(<Header account={null} />);

  it("uses the site's h-16/max-w-6xl/px-4 layout and renders the wordmark/nav", () => {
    const output = html();
    expect(output).toContain("sticky top-0 z-50");
    expect(output).toContain("border-b-2 border-ink bg-cream");
    expect(output).toContain("h-16");
    expect(output).toContain("max-w-6xl");
    expect(output).toContain("px-4 sm:px-6");
    expect(output).toContain("rounded-none border-2 border-ink");
    expect(output).toContain("shadow-hard-sm");
    expect(output).toContain("BYTE.");
    expect(output).toContain("Recipes");
    expect(output).toContain("Shop");
    expect(output).toContain("Log");
    expect(output).toContain("BYTE CLUB");
    expect(output).toContain("Tools");
  });

  it("marks the current destination and includes vertical-aware active/focus states", () => {
    const output = html();
    expect(output).toContain('aria-current="page"');
    expect(output).toContain("nav-active");
    expect(output).toContain("text-[var(--vertical-primary)]");
    expect(output).toContain("focus-visible:ring-[var(--vertical-accent)]");
  });

  it("exposes an accessible expandable search control and mobile sheet trigger", () => {
    const output = html();
    expect(output).toContain('aria-label="Search"');
    expect(output).toContain('aria-controls="mobile-site-search"');
    expect(output).toContain('aria-label="Open menu"');
    expect(output).toContain('aria-expanded="false"');
    expect(output).toContain("/cart");
    expect(output).toContain("Change language");
    // Header icon actions go through the shared ui/Button primitive.
    expect(output).toContain('data-slot="button"');
  });
});
