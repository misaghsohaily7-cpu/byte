"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  BarChart3,
  ChefHat,
  ExternalLink,
  Gift,
  ListVideo,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { PanelLangToggle } from "@/components/admin/panel-lang-toggle";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";

type PanelNavItem = {
  href: string;
  labelFa: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ADMIN_PREVIEW_SWITCHER = [
  { href: "/admin", fa: "پنل مدیر اصلی", en: "Admin" },
  { href: "/creator/panel", fa: "پنل کریتور", en: "Creator" },
  { href: "/partner/panel", fa: "پنل همکار", en: "Partner" },
  { href: "/me", fa: "پنل کاربر", en: "User" },
] as const;

function isLinkActive(pathname: string, href: string) {
  if (href === "/creator/panel") {
    return pathname === "/creator/panel" || pathname === "/creator" || pathname === "/editor/panel";
  }
  if (href === "/admin/recipes") {
    return (
      pathname === "/admin/recipes" ||
      (pathname.startsWith("/admin/recipes/") && pathname !== "/admin/recipes/new")
    );
  }
  if (href === "/admin/creator/recipes") {
    return pathname === "/admin/creator/recipes";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function PanelNavList({
  items,
  pathname,
  isFa,
  onNavigate,
}: {
  items: PanelNavItem[];
  pathname: string;
  isFa: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label={isFa ? "بخش‌های پنل کریتور" : "Creator panel navigation"} className="flex flex-col gap-1.5">
      {items.map((item) => {
        const Icon = item.icon;
        const active = isLinkActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "pressable-sm flex min-h-[42px] items-center gap-2.5 rounded-base border-2 px-3 py-2 font-bold transition-colors",
              isFa ? "font-body text-xs" : "font-mono text-[11px] uppercase tracking-wider",
              active
                ? "border-mustard bg-mustard text-ink-on-accent shadow-hard-xs"
                : "border-transparent text-cream/85 hover:border-mustard hover:bg-cream hover:text-ink",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span>{isFa ? item.labelFa : item.labelEn}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function RolePanelShell({
  userName,
  roleLabelFa,
  roleLabelEn,
  isAdminPreview = false,
  previewTargetLabel,
  canManagePlaylists = false,
  hasCreatorTools = true,
  children,
}: {
  userName: string;
  roleLabelFa: string;
  roleLabelEn: string;
  isAdminPreview?: boolean;
  previewTargetLabel?: string;
  canManagePlaylists?: boolean;
  hasCreatorTools?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { dir, isFa, text } = useAdminLang();

  useEffect(() => {
    document.documentElement.removeAttribute("data-vertical");
  }, []);

  const items: PanelNavItem[] = [
    { href: "/creator/panel", labelFa: "پیشخوان کریتور", labelEn: "Creator Home", icon: Sparkles },
    {
      href: canManagePlaylists ? "/admin/recipes" : "/admin/creator/recipes",
      labelFa: "دستورپخت‌های من",
      labelEn: "My Recipes",
      icon: ChefHat,
    },
    {
      href: hasCreatorTools ? "/admin/creator/recipes/new" : "/admin/recipes/new",
      labelFa: "ثبت دستور جدید",
      labelEn: "New Recipe",
      icon: Plus,
    },
    ...(canManagePlaylists
      ? [{ href: "/admin/playlists", labelFa: "پلی‌لیست‌ها", labelEn: "Playlists", icon: ListVideo }]
      : []),
    ...(hasCreatorTools
      ? [
          { href: "/admin/creator/analytics", labelFa: "آمار بازدید", labelEn: "Analytics", icon: BarChart3 },
          { href: "/admin/creator/referrals", labelFa: "معرفی و دعوت", labelEn: "Referrals", icon: Gift },
          { href: "/admin/creator/profile", labelFa: "پروفایل و تأیید", labelEn: "Profile & Verify", icon: UserRound },
        ]
      : []),
  ];

  const title = text("پنل کریتور", "Creator Panel");
  const roleLabel = text(roleLabelFa, roleLabelEn);

  const sidebarFooter = (
    <div className="mt-auto space-y-3 pt-5">
      <div className="rounded-base border border-cream/20 bg-cream/5 p-3">
        <p className="truncate font-body text-xs font-bold text-cream">{userName || text("کریتور بایت", "BYTE Creator")}</p>
        <p className="mt-1 font-body text-[11px] text-muted-on-dark">
          {text("نقش:", "Role:")} {roleLabel}
        </p>
      </div>
      {isAdminPreview && (
        <Button asChild variant="mustard" size="sm" className="w-full font-body text-xs font-bold">
          <Link href="/admin">{text("بازگشت به پنل مدیر اصلی", "Back to Admin Panel")}</Link>
        </Button>
      )}
      <div className="flex items-center gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="flex-1 border-cream/30 bg-ink px-2 font-body text-xs font-semibold text-cream/90 hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
        >
          <Link href="/">
            <ExternalLink className="size-3.5" aria-hidden />
            {text("سایت اصلی", "View site")}
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => signOut({ callbackUrl: "/" })}
          className="flex-1 border-cream/30 bg-ink px-2 font-body text-xs font-semibold text-cream/90 hover:border-brand hover:bg-brand-deep hover:text-surface"
        >
          <LogOut className="size-3.5" aria-hidden />
          {text("خروج", "Sign out")}
        </Button>
      </div>
    </div>
  );

  return (
    <div
      data-theme="light"
      data-admin-light
      dir={dir}
      className={cn(
        "flex min-h-screen flex-col overflow-x-clip bg-cream text-ink lg:flex-row",
        isFa ? "font-body" : "[font-family:var(--font-grotesk),sans-serif]",
      )}
    >
      {/* ── سایدبار اختصاصی پنل کریتور ── */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-e border-border/50 bg-ink p-4 text-cream lg:flex">
        <div className="mb-5 border-b border-cream/15 pb-4">
          <Link href="/" className="inline-flex min-h-10 items-center">
            <ByteWordmark className="font-display text-2xl font-black tracking-[-0.075em] text-cream" />
          </Link>
          <p className="mt-2 flex items-center gap-2 font-body text-xs font-bold text-mustard">
            <span aria-hidden className="size-2 rounded-base bg-brand" />
            {title}
          </p>
        </div>
        <PanelNavList items={items} pathname={pathname} isFa={isFa} />
        {sidebarFooter}
      </aside>

      {/* ── نوار موبایل ── */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border/50 bg-ink px-3 py-2 text-cream shadow-hard-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={text("باز کردن منوی پنل", "Open panel menu")}
                className="border-muted-on-dark bg-ink text-cream hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
              >
                <Menu className="size-4" aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="start"
              dir={dir}
              className="flex w-72 flex-col overflow-y-auto border-border !bg-ink p-4 !text-cream sm:max-w-xs"
            >
              <SheetHeader className="border-b border-cream/15 p-0 pb-3 text-start">
                <SheetTitle className="flex items-center text-cream">
                  <ByteWordmark className="font-display text-2xl font-black tracking-[-0.075em] text-cream" />
                </SheetTitle>
                <p className="mt-1 font-body text-xs font-bold text-mustard">{title}</p>
              </SheetHeader>
              <div className="mt-4 flex flex-1 flex-col">
                <PanelNavList
                  items={items}
                  pathname={pathname}
                  isFa={isFa}
                  onNavigate={() => setMobileMenuOpen(false)}
                />
                {sidebarFooter}
              </div>
            </SheetContent>
          </Sheet>
          <span className="font-body text-sm font-bold text-cream">{title}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <PanelLangToggle tone="dark" />
          {isAdminPreview && (
            <Button asChild size="xs" variant="mustard" className="font-body text-xs font-bold">
              <Link href="/admin">{text("مدیر", "Admin")}</Link>
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            size="icon-sm"
            className="border-muted-on-dark bg-ink text-cream/90 hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
          >
            <Link href="/" aria-label={text("سایت اصلی", "View site")}>
              <ExternalLink className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </div>

      {/* ── محتوای اصلی ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {isAdminPreview && (
          <div className="border-b border-border/50 bg-mustard px-4 py-2.5 text-ink-on-accent">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-body text-xs font-bold">
                <ShieldCheck className="size-4 shrink-0" aria-hidden />
                <span>
                  {text("حالت پیش‌نمایش مدیر اصلی — در حال مشاهدهٔ پنل کریتور", "Admin Preview Mode — Viewing Creator Panel")}
                  {previewTargetLabel ? ` (${previewTargetLabel})` : ""}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {ADMIN_PREVIEW_SWITCHER.map((dest) => (
                  <Link
                    key={dest.href}
                    href={dest.href}
                    className={cn(
                      "rounded-base border-2 border-border px-2.5 py-0.5 font-body text-[11px] font-bold transition-colors",
                      pathname === dest.href
                        ? "bg-ink text-cream"
                        : "bg-surface text-ink hover:bg-cream",
                    )}
                  >
                    {isFa ? dest.fa : dest.en}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="border-b border-border/50 bg-ink px-4 py-2 text-cream md:px-6">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-body text-xs font-bold">
              <span aria-hidden className="size-2 bg-mustard" />
              {title}
            </span>
            <div className="flex items-center gap-3">
              <span dir="ltr" className="hidden font-mono text-[10px] font-bold uppercase tracking-wider text-muted-on-dark sm:inline">
                BYTE · CREATOR PANEL
              </span>
              <PanelLangToggle tone="dark" className="hidden lg:inline-flex" />
            </div>
          </div>
        </div>

        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl p-4 md:p-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
