/** Server-rendered contracts for BYTE's warm line-icon header. */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const languageState = vi.hoisted(() => ({ isFa: false }));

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
  useSession: () => ({ status: "unauthenticated", data: null }),
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: languageState.isFa,
    lang: "en",
    toggle: vi.fn(),
    t: (_block: unknown, key: string) =>
      ({
        menu_open: "Open menu",
        menu_fa: "منو",
        menu_en: "MENU",
        recipes: "Recipes",
        products: "Shop",
        articles: "Log",
        tools: "Tools",
        search: "Search",
        switch_lang: "Change language",
        signin_short: "Sign in",
        label: "Favorites",
        home: "Home",
      })[key] ?? key,
  }),
}));
vi.mock("@/context/favorites-context", () => ({ useFavorites: () => ({ count: 3 }) }));
vi.mock("@/data/client", () => ({
  UI: {
    header: {
      menu_open: "Open menu",
      menu_fa: "منو",
      menu_en: "MENU",
      recipes: "Recipes",
      products: "Shop",
      articles: "Log",
      tools: "Tools",
      search: "Search",
      switch_lang: "Change language",
      signin_short: "Sign in",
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
  CartLink: ({ className, showLabel }: { className?: string; showLabel?: boolean }) => (
    <a href="/cart" aria-label="Cart (2)" title="Cart" className={className}>
      <span aria-hidden="true">[cart icon]</span>{showLabel && <span>Cart</span>}
    </a>
  ),
}));
vi.mock("@/components/layout/account-menu", () => ({ AccountMenu: () => null }));
vi.mock("@/components/brand/byte-wordmark", () => ({ ByteWordmark: () => <span>BYTE.</span> }));
vi.mock("@/components/system/theme-provider", () => ({
  useTheme: () => ({ theme: "light", toggle: vi.fn() }),
}));

import { Header } from "./header";

const html = (account: Parameters<typeof Header>[0]["account"] = null) =>
  renderToString(<Header account={account} />).replace(/<!-- -->/g, "");

describe("warm line-icon header SSR", () => {
  it("keeps a sticky warm shell with the centered page width", () => {
    const output = html();
    expect(output).toContain("sticky top-0 z-50");
    expect(output).toContain("bg-cream");
    expect(output).toContain("border-b-2 border-ink");
    expect(output).toContain("h-16");
    expect(output).toContain("max-w-6xl");
    expect(output).toContain("2xl:max-w-[1280px]");
    expect(output).toContain("shadow-[0_3px_0_0_var(--color-ink)]");
    expect(output).toContain('aria-label="BYTE home"');
  });

  it("renders every primary route as a labeled key with a shared line icon", () => {
    const output = html();
    for (const label of ["Recipes", "Shop", "Log", "BYTE CLUB", "Tools"]) {
      expect(output).toContain(label);
    }
    expect(output).toContain('aria-current="page"');
    expect(output).toContain("bg-mustard shadow-none");
    expect(output).toContain('stroke-width="1.8"');
  });

  it("renders icon-only actions, promotes favorites, and removes the more menu", () => {
    const output = html();
    expect(output).toContain('aria-label="Search"');
    expect(output).toContain('id="header-search"');
    expect(output).toContain('class="absolute inset-x-0 top-full border-b-2 border-ink bg-cream px-3 py-3 shadow-hard sm:px-6"');
    expect(output).toContain('aria-controls="header-search"');
    expect(output).toContain('aria-label="Cart (2)"');
    expect(output).toContain('href="/login" aria-label="Sign in" title="Sign in"');
    expect(output).toContain('href="/favorites" aria-label="Favorites (3)" title="Favorites"');
    expect(output).not.toContain("MORE");
    expect(output).not.toContain("Search</span></button>");
    expect(output).not.toContain("Cart</span>");

    const order = [
      output.indexOf('title="حالت شب و روز / Day and night mode"'),
      output.indexOf('aria-label="Change language"'),
      output.indexOf('aria-label="Search"'),
      output.indexOf('href="/login"'),
      output.indexOf('href="/cart"'),
      output.indexOf('href="/favorites"'),
    ];
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("keeps language and theme controls visible in the compact header", () => {
    languageState.isFa = false;
    const output = html();
    expect(output).toContain('aria-label="Change language"');
    expect(output).toContain(">FA</span></button>");
    expect(output).not.toContain('name="language"');
    expect(output).toContain('role="switch"');
    expect(output).toContain('aria-checked="false"');
    expect(output).toContain("!h-9 !w-12");

    languageState.isFa = true;
    expect(html()).toContain(">EN</span></button>");
    languageState.isFa = false;
  });

  it("keeps the compact menu trigger labeled and expandable", () => {
    const output = html();
    expect(output).toContain('aria-label="Open menu"');
    expect(output).toContain('aria-expanded="false"');
    expect(output).toContain("MENU</span></button>");
  });

  it("does not use rounded or glass styling", () => {
    const output = html({ role: "editor", isPartner: false, email: "e@test.byte" });
    expect(output).not.toContain("backdrop-blur");
    expect(output).not.toContain("rounded-2xl");
    expect(output).not.toContain("rounded-lg");
  });
});
