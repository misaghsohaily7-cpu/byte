import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const cartState = vi.hoisted(() => ({ count: 2 }));
const languageState = vi.hoisted(() => ({ isFa: false }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: React.ComponentProps<"button">) => <button {...props}>{children}</button>,
}));
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children, dir }: { children: React.ReactNode; dir?: "rtl" | "ltr" }) => <div data-menu-dir={dir}>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children, align, ...props }: React.ComponentProps<"div"> & { align?: "start" | "center" | "end" }) => <div role="menu" data-align={align} {...props}>{children}</div>,
  DropdownMenuItem: ({ children, asChild: _asChild, onSelect: _onSelect, ...props }: React.ComponentProps<"div"> & { asChild?: boolean; onSelect?: (event: { preventDefault: () => void }) => void }) => <div role="menuitem" {...props}>{children}</div>,
  DropdownMenuSeparator: (props: React.ComponentProps<"hr">) => <hr {...props} />,
}));
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: languageState.isFa,
    t: (block: Record<string, string>, key: string) => block[`${key}_en`] ?? block[key] ?? key,
  }),
}));
vi.mock("@/context/favorites-context", () => ({ useFavorites: () => ({ count: 3 }) }));
vi.mock("@/context/cart-context", () => ({ useCart: () => ({ count: cartState.count }) }));
vi.mock("@/data/client", () => ({
  UI: {
    auth: {
      signin_aria_en: "Sign in or create an account",
      signin_short_en: "LOGIN",
      register_btn_en: "CREATE ACCOUNT",
      signout_aria_en: "Sign out of BYTE",
    },
    acct: {
      menu_aria_en: "ACCOUNT MENU",
      admin_panel_en: "ADMIN PANEL",
      my_dash_en: "MY DASHBOARD",
      signout_en: "SIGN OUT",
    },
    favorites: { label_en: "FAVORITES" },
    cart: { title_en: "YOUR CART" },
  },
}));
vi.mock("@/components/brand/byte-icon", () => ({ ByteIcon: () => <span aria-hidden="true" /> }));

import { AccountMenu } from "./account-menu";

describe("account drawer quick links", () => {
  it("aligns the account dropdown to the RTL start edge in Persian", () => {
    languageState.isFa = true;
    const markup = renderToStaticMarkup(<AccountMenu account={null} iconOnly />);
    languageState.isFa = false;

    expect(markup).toContain('data-menu-dir="rtl"');
    expect(markup).toContain('data-align="start"');
  });

  it("keeps the account dropdown aligned to the end in English", () => {
    const markup = renderToStaticMarkup(<AccountMenu account={null} iconOnly />);

    expect(markup).toContain('data-menu-dir="ltr"');
    expect(markup).toContain('data-align="end"');
  });

  it("offers favorites, cart, and sign-in choices to guests", () => {
    const markup = renderToStaticMarkup(<AccountMenu account={null} iconOnly />);

    expect(markup).toContain('data-favorites-count-badge=""');
    expect(markup).toContain('data-cart-count-badge=""');
    expect(markup).toContain('aria-label="Sign in or create an account, 3 favorites, 2 items in cart"');
    expect(markup).toContain('href="/favorites" aria-label="FAVORITES (3)"');
    expect(markup).toContain('href="/cart" aria-label="YOUR CART (2)"');
    expect(markup).toContain('href="/login"');
    expect(markup).toContain('href="/register"');
    expect(markup).not.toContain('href="/me"');
  });

  it("keeps the same quick links alongside role-specific destinations for members", () => {
    const markup = renderToStaticMarkup(
      <AccountMenu account={{ role: "admin", isPartner: false, email: "private@example.test" }} iconOnly />,
    );

    expect(markup).toContain('href="/favorites" aria-label="FAVORITES (3)"');
    expect(markup).toContain('href="/cart" aria-label="YOUR CART (2)"');
    expect(markup).toContain('href="/admin"');
    expect(markup).toContain('href="/me"');
    expect([...markup.matchAll(/href="\/favorites"/g)]).toHaveLength(1);
    expect(markup).not.toContain("private@example.test");
  });

  it("keeps both counters visible when the cart is empty", () => {
    cartState.count = 0;
    const markup = renderToStaticMarkup(<AccountMenu account={null} iconOnly />);
    cartState.count = 2;

    expect(markup).toContain('data-favorites-count-badge=""');
    expect(markup).toContain('data-cart-count-badge=""');
    expect(markup).toContain('aria-label="Sign in or create an account, 3 favorites, 0 items in cart"');
  });
});
