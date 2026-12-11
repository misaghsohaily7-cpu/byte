"use client";

/**
 * N1 — ROLE-AWARE ACCOUNT MENU (desktop dropdown + one-click quick chip +
 * shared piece renderer the mobile drawer reuses).
 *
 * Everything role-shaped comes from accountDestinations() — the single
 * matrix in src/lib/account-nav.ts — so trigger label, quick chip and
 * menu items agree everywhere by construction. The account data itself is
 * resolved SERVER-SIDE (src/lib/account.ts) and rendered with role on the
 * first paint: this component only owns open/close + the sign-out tap.
 *
 * Behavior: Radix DropdownMenu gives outside-click + Escape close and the
 * aria-haspopup/aria-expanded plumbing; items carry the FA line + mono EN
 * line (RecipeJump convention) and flip with the language context.
 */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  ClipboardList,
  ChefHat,
  Handshake,
  Heart,
  LogOut,
  PenLine,
  ShoppingBag,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { accountDestinations, type AccountMenuItem, type AccountView } from "@/lib/account-nav";
import { cn } from "@/lib/utils";
import { ByteIcon } from "@/components/brand/byte-icon";
import { useFavorites } from "@/context/favorites-context";
import { useCart } from "@/context/cart-context";

const FA_INT_FORMAT = new Intl.NumberFormat("fa-IR");
const EN_INT_FORMAT = new Intl.NumberFormat("en-US");

const ICONS: Record<AccountMenuItem["key"], LucideIcon> = {
  admin_panel: ShieldCheck,
  editor_panel: PenLine,
  creator_studio: ChefHat,
  partner_dash: Handshake,
  app_status: ClipboardList,
  my_dash: User,
  favorites: Heart,
};

/** ONE bilingual row (FA line + mono EN line) — drawer and dropdown share it. */
export function AccountRow({
  item,
  onAction,
  className,
}: {
  item: AccountMenuItem;
  onAction?: () => void;
  className?: string;
}) {
  const acct = UI.acct as Record<string, string>;
  const Icon = ICONS[item.key];
  return (
    <Link
      href={item.href}
      onClick={onAction}
      className={cn("flex items-center gap-3 text-start", className)}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span dir="rtl" className="block truncate text-sm font-bold leading-5">
          {acct[`${item.key}_fa`] ?? item.key}
        </span>
        <span
          dir="ltr"
          className="block truncate font-mono text-[9px] font-bold uppercase tracking-widest text-ink/60"
        >
          {acct[`${item.key}_en`] ?? item.key.toUpperCase()}
        </span>
      </span>
    </Link>
  );
}

/** The role chip trigger (used at EVERY viewport — mobile header row too). */
export function AccountMenu({
  account,
  iconOnly = false,
  className,
}: {
  account: AccountView | null;
  iconOnly?: boolean;
  className?: string;
}) {
  const { t, isFa } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const auth = UI.auth as Record<string, string>;
  const acct = UI.acct as Record<string, string>;
  const favorites = UI.favorites as Record<string, string>;
  const cart = UI.cart as Record<string, string>;
  const { count: favoriteCount } = useFavorites();
  const { count: cartCount } = useCart();
  const dest = account ? accountDestinations(account) : null;
  const favoritesLabel = isFa ? favorites.label_fa : favorites.label_en;
  const cartLabel = isFa ? cart.title_fa : cart.title_en;
  const numberFormat = isFa ? FA_INT_FORMAT : EN_INT_FORMAT;
  const localizedFavoriteCount = numberFormat.format(favoriteCount);
  const localizedCartCount = numberFormat.format(cartCount);
  const accountButtonAriaLabel = dest
    ? `${t(acct, "menu_aria")}: ${dest.triggerLabel}`
    : t(auth, "signin_aria");

  const doSignOut = () => {
    void signOut({ redirect: false }).then(() => router.push("/"));
  };

  return (
    <DropdownMenu dir={isFa ? "rtl" : "ltr"}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={iconOnly ? "icon" : "sm"}
          aria-label={accountButtonAriaLabel}
          title={dest?.triggerLabel ?? t(auth, "signin_short")}
          className={cn(
            "pressable-sm relative flex h-12 items-center gap-1.5 px-2.5 focus-visible:ring-[var(--vertical-accent)]",
            className,
          )}
        >
          <ByteIcon name="account" className="h-6 w-6" />
          {!iconOnly && (
            <>
              <span dir="ltr" className="font-mono text-xs font-bold tracking-widest">
                {dest?.triggerLabel ?? (isFa ? "حساب" : "ACCOUNT")}
              </span>
              <ByteIcon name="down" className="h-4 w-4 opacity-70" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={isFa ? "start" : "end"}
        sideOffset={8}
        className="w-60 rounded-base border-2 border-border bg-cream font-body text-start shadow-hard"
      >
        <DropdownMenuItem asChild className="px-3 py-2 focus:bg-surface-dim">
          <Link
            href="/favorites"
            aria-label={`${favoritesLabel} (${favoriteCount})`}
            aria-current={pathname === "/favorites" ? "page" : undefined}
            className="flex items-center gap-3 text-sm font-medium"
          >
            <Heart className="h-4 w-4 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 flex-1">{favoritesLabel}</span>
            {favoriteCount > 0 && (
              <span dir="ltr" className="min-w-5 rounded-base border border-border/30 px-1 text-center font-mono text-[10px]">
                {localizedFavoriteCount}
              </span>
            )}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="px-3 py-2 focus:bg-surface-dim">
          <Link
            href="/cart"
            aria-label={`${cartLabel} (${cartCount})`}
            aria-current={pathname === "/cart" ? "page" : undefined}
            className="flex items-center gap-3 text-sm font-medium"
          >
            <ShoppingBag className="h-4 w-4 shrink-0 text-leaf" aria-hidden />
            <span className="min-w-0 flex-1">{cartLabel}</span>
            {cartCount > 0 && (
              <span dir="ltr" className="min-w-5 rounded-base border border-border/30 px-1 text-center font-mono text-[10px]">
                {localizedCartCount}
              </span>
            )}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-border/20" />
        {dest ? dest.items.filter((item) => item.key !== "favorites" && item.key !== "admin_panel").map((item) => (
          <DropdownMenuItem
            key={item.key}
            asChild
            className="px-3 py-2 focus:bg-surface-dim"
          >
            <AccountRow item={item} />
          </DropdownMenuItem>
        )) : (
          <>
            <DropdownMenuItem asChild className="px-3 py-2 focus:bg-surface-dim">
              <Link href="/login" className="flex items-center gap-3"><User className="h-4 w-4 shrink-0" aria-hidden />{t(auth, "signin_short")}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="px-3 py-2 focus:bg-surface-dim">
              <Link href="/register" className="flex items-center gap-3"><User className="h-4 w-4 shrink-0" aria-hidden />{t(auth, "register_btn")}</Link>
            </DropdownMenuItem>
          </>
        )}
        {dest && <>
          <DropdownMenuSeparator className="bg-border/20" />
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              doSignOut();
            }}
            aria-label={t(auth, "signout_aria")}
            className="px-3 py-2 text-brand-deep focus:bg-surface-dim"
          >
            <AccountSignOutRow />
          </DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* Sign Out carries no href — same two-line shape, button-friendly markup. */
function AccountSignOutRow() {
  const acct = UI.acct as Record<string, string>;
  return (
    <span className="flex items-center gap-3 text-start">
      <LogOut className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span dir="rtl" className="block truncate text-sm font-bold leading-5">
          {acct.signout_fa ?? "خروج"}
        </span>
        <span
          dir="ltr"
          className="block truncate font-mono text-[9px] font-bold uppercase tracking-widest opacity-60"
        >
          {acct.signout_en ?? "SIGN OUT"}
        </span>
      </span>
    </span>
  );
}

/** Desktop one-click shortcut next to the cart: PANEL / PARTNER / ME. */
export function AccountQuickChip({ account }: { account: AccountView }) {
  const dest = accountDestinations(account);
  if (!dest.quickChip) return null;
  return (
    <Button
      asChild
      variant="mustard"
      size="sm"
      className="hidden h-12 px-3 md:flex"
    >
      <Link
        href={dest.quickChip.href}
        aria-label={`${dest.quickChip.label} → ${dest.quickChip.href}`}
      >
        <span dir="ltr" className="font-mono text-xs font-bold tracking-widest">
          {dest.quickChip.label}
        </span>
      </Link>
    </Button>
  );
}
