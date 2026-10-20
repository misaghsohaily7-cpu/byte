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
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  ClipboardList,
  Handshake,
  Heart,
  LogOut,
  PenLine,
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

const ICONS: Record<AccountMenuItem["key"], LucideIcon> = {
  admin_panel: ShieldCheck,
  editor_panel: PenLine,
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
  account: AccountView;
  iconOnly?: boolean;
  className?: string;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const auth = UI.auth as Record<string, string>;
  const acct = UI.acct as Record<string, string>;
  const dest = accountDestinations(account);

  const doSignOut = () => {
    void signOut({ redirect: false }).then(() => router.push("/"));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${t(acct, "menu_aria")}: ${dest.triggerLabel} — ${account.email}`}
          title={dest.triggerLabel}
          className={cn(
            "flex h-12 items-center gap-1.5 rounded-none border-2 border-ink bg-surface px-2.5 text-ink shadow-hard-sm pressable-sm",
            "hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)]",
            className,
          )}
        >
          <ByteIcon name="account" className="h-6 w-6" />
          {!iconOnly && (
            <>
              <span dir="ltr" className="font-mono text-xs font-bold tracking-widest">
                {dest.triggerLabel}
              </span>
              <ByteIcon name="down" className="h-4 w-4 opacity-70" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-60 rounded-none border-2 border-ink bg-cream font-mono shadow-hard"
      >
        {dest.items.map((item) => (
          <DropdownMenuItem
            key={item.key}
            asChild
            className="rounded-none px-3 py-2 focus:bg-surface-dim"
          >
            <AccountRow item={item} />
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="bg-ink/20" />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            doSignOut();
          }}
          aria-label={t(auth, "signout_aria")}
          className="rounded-none px-3 py-2 text-brand-deep focus:bg-surface-dim"
        >
          <AccountSignOutRow />
        </DropdownMenuItem>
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
    <Link
      href={dest.quickChip.href}
      aria-label={`${dest.quickChip.label} → ${dest.quickChip.href}`}
      className={cn(
        "hidden h-12 items-center border-2 border-ink bg-mustard px-3 text-ink-on-accent pressable-sm",
        "hover:bg-mustard/90 md:flex",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-cream",
      )}
    >
      <span dir="ltr" className="font-mono text-xs font-bold tracking-widest">
        {dest.quickChip.label}
      </span>
    </Link>
  );
}
