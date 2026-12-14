/** Server-rendered contracts for BYTE's crisp white two-tier header. */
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
    lang: languageState.isFa ? "fa" : "en",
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
        us: "US",
        about_us: "About us",
        contact_us: "Contact us",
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
  useContent: () => ({
    getVerticals: () => ["cooking", "health", "bakery", "pastry", "coffee", "drinks"].map((id) => ({
      id,
      name_fa: id,
      name_en: id,
      color: "mustard",
      tagline_fa: "",
      tagline_en: "",
    })),
    getRandomVariation: () => ({ recipeSlug: "barbari", variationSlug: "classic" }),
    searchByte: () => [],
  }),
  UI: {
    header: {
      menu_open: "Open menu",
      menu_fa: "منو",
      menu_en: "MENU",
      recipes: "Recipes",
      products: "Shop",
      articles: "Log",
      news: "News",
      tools: "Tools",
      us: "US",
      about_us: "About us",
      contact_us: "Contact us",
      search: "Search",
      switch_lang: "Change language",
      signin_short: "Sign in",
      home: "Home",
    },
    club: { title_en: "BYTE CLUB", title_fa: "بایت کلاب" },
    search: { placeholder_en: "Find a recipe or ingredient…", placeholder_fa: "جستجو…", input_aria: "Search" },
    favorites: { label: "Saved" },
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
vi.mock("@/components/layout/account-menu", () => ({
  AccountMenu: ({ className }: { className?: string }) => <div data-account-menu="" className={className} />,
}));
vi.mock("@/components/brand/byte-wordmark", () => ({ ByteWordmark: () => <span>BYTE.</span> }));
vi.mock("@/components/system/theme-provider", () => ({
  useTheme: () => ({ theme: "light", toggle: vi.fn() }),
}));

import { Header } from "./header";

const html = () =>
  renderToString(<Header />).replace(/<!-- -->/g, "");

describe("vivid white two-tier header SSR", () => {
  it("keeps a sticky desktop shell with mobile scroll-hide opt-in (false on initial SSR)", () => {
    const output = html();
    expect(output).toContain("sticky top-0 z-50");
    expect(output).toContain('data-mobile-hidden="false"');
    expect(output).toContain("bg-surface");
    expect(output).toContain("border-b-2 border-border");
    expect(output).toContain("md:h-16");
    expect(output).not.toContain("max-lg:-translate-y-full");
    expect(output).toContain("h-16");
    expect(output).toContain("max-w-6xl");
    expect(output).toContain("2xl:max-w-[1280px]");
    expect(output).toContain('aria-label="BYTE home"');
  });

  it("renders an always-visible search bar, quick worlds, and all primary routes", () => {
    const output = html();
    expect(output).toContain('id="header-search"');
    expect(output).toContain('placeholder="Find a recipe or ingredient…"');
    expect(output).toContain("rounded-none border-y-0 border-e-0 border-s-2");
    expect(output).toContain("bg-brand-deep text-surface");
    for (const label of ["Surprise Me", "Recipes", "Ingredients", "Occasions", "Cuisines", "In the Kitchen", "Videos", "Shop", "Log", "Community", "BYTE CLUB"]) {
      expect(output).toContain(label);
    }
    expect(output).toContain('aria-current="page"');
    expect(output).toContain("border-brand text-brand-deep");
    expect(output).toContain('stroke-width="1.8"');
    expect(output).toContain("lucide-chevron-down");
    expect(output).toContain('href="/favorites"');
    for (const href of [
      "/recipes",
      "/ingredients",
      "/videos",
      "/log",
      "/shop",
      "/club",
      "/tools",
      "/tags",
      "/playlists",
      "/partners",
      "/about",
      "/contact",
      "/recipes?vertical=cooking",
      "/recipes?vertical=bakery",
      "/recipes?vertical=pastry",
      "/recipes?vertical=coffee",
    ]) {
      expect(output).toContain(`href="${href}"`);
    }
    expect(output).toContain('dir="ltr"');
    languageState.isFa = true;
    expect(html()).toContain('dir="rtl"');
    languageState.isFa = false;
  });

  it("keeps favorites, cart, account, theme, and language controls accessible", () => {
    const output = html();
    expect(output).toContain('aria-label="Search"');
    expect(output).toContain('aria-label="Surprise me with a random recipe"');
    expect(output).toContain('href="/cart"');
    expect(output).toContain('data-account-menu=""');
    expect(output).toContain('title="حالت شب و روز / Day and night mode"');
    expect(output).toContain('aria-label="Change language"');
    expect(output).toContain(">FA</span></button>");

    languageState.isFa = true;
    expect(html()).toContain(">EN</span></button>");
    languageState.isFa = false;
  });

  it("keeps the compact mobile menu trigger and desktop-matched horizontal mobile rail", () => {
    const output = html();
    expect(output).toContain('aria-label="Open menu"');
    expect(output).toContain('aria-expanded="false"');
    expect(output).toContain("MENU</span></button>");
    expect(output).toContain("overflow-x-auto");
    expect(output).toContain("[scrollbar-width:none]");
    expect(output).toContain("max-sm:hidden");
    expect(output).toContain("!h-11 !min-h-11 !w-11");
    expect(output).toContain('href="/recipes?tagGroup=occasion"');
    expect(output).toContain('href="/recipes?tagGroup=heritage"');
    expect(output).not.toContain(">Tools<");
  });

  it("does not use glassmorphism or disallowed heavy rounded-2xl/rounded-lg classes", () => {
    const output = html();
    expect(output).not.toContain("backdrop-blur");
    expect(output).not.toContain("rounded-2xl");
    expect(output).not.toContain("rounded-lg");
  });
});
