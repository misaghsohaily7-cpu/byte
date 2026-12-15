"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  BadgeCheck,
  BarChart3,
  Bot,
  ChefHat,
  Crown,
  ExternalLink,
  FileJson,
  Gift,
  Handshake,
  LayoutDashboard,
  LayoutList,
  ListVideo,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Newspaper,
  Package,
  PenLine,
  ReceiptText,
  Settings,
  Shapes,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tags,
  UserRound,
  Users,
  Video,
  Wand2,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PanelLangToggle } from "@/components/admin/panel-lang-toggle";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { approvalBadgeCount, type AdminApprovalCounts } from "@/lib/admin-approval-badges";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { navModeFor, type NavMode } from "@/lib/influencer-access";
import { cn } from "@/lib/utils";

/**
 * AdminChrome — پوسته دوزبانه پنل مدیریت بایت (فارسی RTL / انگلیسی LTR) در نمای روشن.
 */

type NavItem = {
  href: string;
  labelFa: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  phase?: string;
  draftKey?: "recipes" | "articles" | "products";
};

const NAV_GROUPS: { kickerFa: string; kickerEn: string; items: NavItem[] }[] = [
  {
    kickerFa: "مدیریت محتوا",
    kickerEn: "WORKSPACE",
    items: [
      { href: "/admin", labelFa: "پیشخوان", labelEn: "Dashboard", icon: LayoutDashboard, enabled: true },
      { href: "/admin/analytics", labelFa: "آمار، کلیک و سئو", labelEn: "Analytics & SEO", icon: BarChart3, enabled: true },
      { href: "/admin/content", labelFa: "مرکز محتوا", labelEn: "Content", icon: LayoutList, enabled: true },
      { href: "/admin/recipes", labelFa: "دستورپخت‌ها", labelEn: "Recipes", icon: ChefHat, enabled: true, draftKey: "recipes" },
      { href: "/admin/videos", labelFa: "ویدیوها", labelEn: "Videos", icon: Video, enabled: true },
      { href: "/admin/articles", labelFa: "مقاله‌ها", labelEn: "Articles", icon: Newspaper, enabled: true, draftKey: "articles" },
      { href: "/admin/playlists", labelFa: "پلی‌لیست‌ها", labelEn: "Playlists", icon: ListVideo, enabled: true },
      { href: "/admin/products", labelFa: "محصولات فروشگاه", labelEn: "Products", icon: Package, enabled: true, draftKey: "products" },
    ],
  },
  {
    kickerFa: "بررسی و نظارت",
    kickerEn: "MODERATION",
    items: [
      { href: "/admin/approvals", labelFa: "بررسی و تأییدها", labelEn: "Approvals & Verifications", icon: BadgeCheck, enabled: true },
      { href: "/admin/comments", labelFa: "دیدگاه‌ها", labelEn: "Comments", icon: MessageSquare, enabled: true },
      { href: "/admin/messages", labelFa: "پیام‌ها", labelEn: "Messages", icon: Mail, enabled: true },
      { href: "/admin/partners", labelFa: "همکاران تجاری", labelEn: "Partners", icon: Handshake, enabled: true },
    ],
  },
  {
    kickerFa: "ابزارها و داده‌ها",
    kickerEn: "TOOLS & DATA",
    items: [
      { href: "/admin/tools", labelFa: "ابزارها و محاسبه‌گرها", labelEn: "Tools & Calculators", icon: Wrench, enabled: true },
      { href: "/admin/ingredients", labelFa: "مواد اولیه", labelEn: "Ingredients", icon: Shapes, enabled: true },
      { href: "/admin/tags", labelFa: "برچسب‌ها", labelEn: "Tags", icon: Tags, enabled: true },
      { href: "/admin/import", labelFa: "ورود اطلاعات", labelEn: "Import", icon: FileJson, enabled: true },
      { href: "/admin/media", labelFa: "کتابخانه رسانه", labelEn: "Media", icon: Wand2, enabled: true },
    ],
  },
  {
    kickerFa: "تنظیمات و مالکیت",
    kickerEn: "OWNERS",
    items: [
      { href: "/admin/settings", labelFa: "تنظیمات و کنترل‌سنتر", labelEn: "Settings & Control", icon: Settings, enabled: true },
      { href: "/admin/ads", labelFa: "تبلیغات و اسپانسرها", labelEn: "Ads & Sponsors", icon: Megaphone, enabled: true },
      { href: "/admin/club", labelFa: "بایت کلاب", labelEn: "BYTE Club", icon: SlidersHorizontal, enabled: true },
      { href: "/admin/assistant", labelFa: "چت‌بات هوشمند", labelEn: "AI Chatbot", icon: Bot, enabled: true },
      { href: "/admin/users", labelFa: "کاربران و نقش‌ها", labelEn: "Users & Roles", icon: Users, enabled: true },
      { href: "/admin/members", labelFa: "اعضای کلاب", labelEn: "Members", icon: Crown, enabled: true },
      { href: "/admin/orders", labelFa: "سفارش‌ها", labelEn: "Orders", icon: ShoppingBag, enabled: true },
      { href: "/admin/payments", labelFa: "صف پرداخت‌ها", labelEn: "Payments", icon: ReceiptText, enabled: true },
    ],
  },
];

const PANEL_PREVIEW_NAV: NavItem[] = [
  { href: "/creator/panel", labelFa: "پنل کریتور", labelEn: "Creator Panel", icon: Sparkles, enabled: true },
  { href: "/partner/panel", labelFa: "پنل همکار", labelEn: "Partner Panel", icon: Handshake, enabled: true },
  { href: "/me", labelFa: "پنل کاربر", labelEn: "User Panel", icon: UserRound, enabled: true },
];

const CREATOR_NAV: NavItem[] = [
  { href: "/creator/panel", labelFa: "پیشخوان کریتور", labelEn: "Creator Home", icon: Sparkles, enabled: true },
  { href: "/admin/creator/analytics", labelFa: "آمار بازدید", labelEn: "Analytics", icon: BarChart3, enabled: true },
  { href: "/admin/creator/recipes", labelFa: "دستورهای من", labelEn: "My Recipes", icon: ChefHat, enabled: true },
  { href: "/admin/creator/referrals", labelFa: "معرفی‌ها", labelEn: "Referrals", icon: Gift, enabled: true },
  { href: "/admin/creator/profile", labelFa: "پروفایل من", labelEn: "My Profile", icon: UserRound, enabled: true },
];

const EDITOR_NAV: NavItem[] = [
  { href: "/creator/panel", labelFa: "پنل کریتور", labelEn: "Creator Panel", icon: PenLine, enabled: true },
  { href: "/admin/recipes", labelFa: "دستورپخت‌ها", labelEn: "Recipes", icon: ChefHat, enabled: true },
  { href: "/admin/playlists", labelFa: "پلی‌لیست‌ها", labelEn: "Playlists", icon: ListVideo, enabled: true },
];

const ROLE_LABELS: Record<string, { fa: string; en: string }> = {
  admin: { fa: "مدیر اصلی", en: "Admin" },
  editor: { fa: "کریتور / تحریریه", en: "Creator / Editor" },
  staff: { fa: "کریتور / تحریریه", en: "Creator / Staff" },
  influencer: { fa: "کریتور", en: "Creator" },
  user: { fa: "کاربر", en: "User" },
};

function PendingBadge({ count, isFa }: { count: number | null; isFa: boolean }) {
  if (count === null || count <= 0) return null;
  return (
    <Badge
      variant="solidBrand"
      size="xs"
      aria-label={isFa ? `${count} دیدگاه در انتظار بررسی` : `${count} comments pending moderation`}
      className="ms-auto tabular-nums"
      data-number-locale="latin"
    >
      {count}
    </Badge>
  );
}

function usePendingCommentCount(enabled: boolean) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let activeController: AbortController | null = null;
    const load = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const res = await fetch("/api/admin/comments?scope=counts", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok && !controller.signal.aborted) {
          const data = (await res.json()) as { counts?: { hidden?: number } };
          if (!controller.signal.aborted) setCount(data.counts?.hidden ?? 0);
        }
      } catch {
        /* badge is best-effort */
      }
    };
    void load();
    const onUpdated = () => { void load(); };
    window.addEventListener("byte:comments-updated", onUpdated);
    return () => {
      activeController?.abort();
      window.removeEventListener("byte:comments-updated", onUpdated);
    };
  }, [enabled]);
  return count;
}

function ApprovalBadges({
  href,
  counts,
  isFa,
}: {
  href: string;
  counts: AdminApprovalCounts | null;
  isFa: boolean;
}) {
  const destination = href === "/admin/partners" ? "partners" : "approvals";
  const n = approvalBadgeCount(destination, counts);
  if (n <= 0) return null;
  const label = href === "/admin/partners"
    ? (isFa ? `${n} درخواست همکار در انتظار بررسی` : `${n} partner applications pending`)
    : (isFa ? `${n} دستور یا محصول در انتظار تأیید` : `${n} approvals pending`);
  return (
    <Badge
      variant="solidBrand"
      size="xs"
      aria-label={label}
      className="ms-auto tabular-nums"
      data-number-locale="latin"
    >
      {n}
    </Badge>
  );
}

function useApprovalCounts(enabled: boolean) {
  const [counts, setCounts] = useState<AdminApprovalCounts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let activeController: AbortController | null = null;
    const load = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const res = await fetch("/api/admin/approvals?scope=counts", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok && !controller.signal.aborted) {
          const data = (await res.json()) as { counts?: AdminApprovalCounts };
          if (!controller.signal.aborted) setCounts(data.counts ?? {});
        }
      } catch {
        /* best-effort badge refresh */
      }
    };
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60_000);
    const onUpdated = () => { void load(); };
    window.addEventListener("byte:approvals-updated", onUpdated);
    return () => {
      activeController?.abort();
      window.clearInterval(interval);
      window.removeEventListener("byte:approvals-updated", onUpdated);
    };
  }, [enabled]);
  return counts;
}

function NavLinkItem({
  item,
  pathname,
  compact,
  isFa,
  drafts,
  approvalCounts,
  pendingComments,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  compact: boolean;
  isFa: boolean;
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  approvalCounts: AdminApprovalCounts | null;
  pendingComments: number | null;
  onNavigate?: () => void;
}) {
  const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
  const Icon = item.icon;
  const draftN = item.draftKey ? (drafts?.[item.draftKey] ?? 0) : 0;
  const label = isFa ? item.labelFa : item.labelEn;
  const inner = (
    <>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span
        className={cn(
          isFa ? "font-body text-xs font-bold" : "font-mono text-[11px] font-bold uppercase tracking-wider",
          compact && "whitespace-nowrap",
        )}
      >
        {label}
      </span>
      {!item.enabled && item.phase && (
        <Badge variant="outline" size="xs" className="ms-auto border-current bg-transparent text-current opacity-75">
          {item.phase}
        </Badge>
      )}
      {draftN > 0 && (
        <Badge
          variant="mustard"
          size="xs"
          aria-label={isFa ? `${draftN} پیش‌نویس` : `${draftN} drafts`}
          className="ms-auto tabular-nums"
          data-number-locale="latin"
        >
          {draftN}
        </Badge>
      )}
      {item.href === "/admin/comments" && <PendingBadge count={pendingComments} isFa={isFa} />}
      {(item.href === "/admin/approvals" || item.href === "/admin/partners") && (
        <ApprovalBadges href={item.href} counts={approvalCounts} isFa={isFa} />
      )}
    </>
  );
  const base = cn(
    "admin-nav-link pressable-sm flex min-h-[40px] items-center gap-2 rounded-base border-2 px-2.5 py-1.5",
    compact && "shrink-0",
    active
      ? "nav-item-active border-mustard bg-mustard text-ink-on-accent shadow-hard-xs"
      : "border-transparent text-cream/85 hover:border-mustard hover:bg-cream hover:text-ink",
    !item.enabled && "pointer-events-none cursor-not-allowed opacity-40",
  );
  if (!item.enabled) {
    return (
      <span className={base} aria-disabled="true">
        {inner}
      </span>
    );
  }
  return (
    <Link href={item.href} onClick={onNavigate} className={base} aria-current={active ? "page" : undefined}>
      {inner}
    </Link>
  );
}

function NavLinks({
  compact = false,
  mode,
  isFa,
  creatorEnabled = false,
  drafts,
  approvalCounts,
  pendingComments,
  onNavigate,
}: {
  compact?: boolean;
  mode: NavMode;
  isFa: boolean;
  creatorEnabled?: boolean;
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  approvalCounts: AdminApprovalCounts | null;
  pendingComments: number | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = useMemo(
    () =>
      mode === "creator"
        ? [{ kickerFa: "پنل کریتور", kickerEn: "CREATOR PANEL", items: CREATOR_NAV }]
        : mode === "editor"
          ? [
              { kickerFa: "پنل کریتور", kickerEn: "CREATOR PANEL", items: EDITOR_NAV },
              ...(creatorEnabled ? [{ kickerFa: "ابزارهای کریتور", kickerEn: "CREATOR TOOLS", items: CREATOR_NAV }] : []),
            ]
          : [
              ...NAV_GROUPS,
              { kickerFa: "پیش‌نمایش پنل نقش‌ها", kickerEn: "ROLE PANELS", items: PANEL_PREVIEW_NAV },
              ...(creatorEnabled ? [{ kickerFa: "ابزارهای کریتور", kickerEn: "CREATOR TOOLS", items: CREATOR_NAV }] : []),
            ],
    [mode, creatorEnabled],
  );

  if (compact) {
    return (
      <nav aria-label={isFa ? "بخش‌های پنل مدیریت" : "Admin sections"} className="flex flex-wrap items-center gap-1">
        {groups.flatMap((g) => g.items).map((item) => (
          <NavLinkItem key={item.href} item={item} pathname={pathname} compact isFa={isFa} drafts={drafts} approvalCounts={approvalCounts} pendingComments={pendingComments} onNavigate={onNavigate} />
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label={isFa ? "بخش‌های پنل مدیریت" : "Admin sections"} className="flex flex-col">
      {groups.map((g) => (
        <div key={g.kickerEn} className="mb-1">
          <p
            className={cn(
              "flex items-center gap-2 px-2.5 pb-1 pt-3 font-bold text-muted-on-dark",
              isFa ? "font-body text-[11px]" : "font-mono text-[9px] uppercase tracking-[0.28em]",
            )}
          >
            <span aria-hidden className="size-1.5 rounded-base bg-mustard" /> {isFa ? g.kickerFa : g.kickerEn}
          </p>
          <div className="flex flex-col gap-1">
            {g.items.map((item) => (
              <NavLinkItem key={item.href} item={item} pathname={pathname} compact={false} isFa={isFa} drafts={drafts} approvalCounts={approvalCounts} pendingComments={pendingComments} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function AdminChrome({
  userName,
  role,
  creatorEnabled = false,
  drafts,
  children,
}: {
  userName: string;
  role: string;
  creatorEnabled?: boolean;
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { dir, isFa, text } = useAdminLang();

  /* D5 — ADMIN ISOLATION: strip any public vertical theme leaked onto <html> */
  useEffect(() => {
    document.documentElement.removeAttribute("data-vertical");
  }, []);

  const mode = navModeFor(role, creatorEnabled);
  const isCreator = mode === "creator";
  const isAdmin = role === "admin";
  const approvalCounts = useApprovalCounts(isAdmin);
  const pendingComments = usePendingCommentCount(isAdmin);
  const rolePair = ROLE_LABELS[role];
  const roleLabel = rolePair ? text(rolePair.fa, rolePair.en) : role;

  const accountFooter = (
    <div className="mt-auto space-y-3 pt-4">
      <div className="rounded-base border border-cream/20 bg-cream/5 p-2.5">
        <p className="truncate font-body text-xs font-bold text-cream">{userName || text("مدیر بایت", "BYTE Staff")}</p>
        <p className="mt-1 font-body text-[11px] text-muted-on-dark">
          {text("نقش:", "Role:")} {roleLabel}
        </p>
      </div>
      <p dir="ltr" className="font-mono text-[9px] uppercase tracking-[0.2em] text-cream/45">
        {mode === "editor" || mode === "creator"
          ? "BYTE · CREATOR PANEL"
          : "BYTE · ADMIN CONTROL"}
      </p>
      <div className="flex items-center gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="admin-sidebar-key flex-1 border-cream/30 bg-ink px-2 font-body text-xs font-bold text-cream/90 hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
        >
          <Link href="/">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            {text("مشاهده سایت", "View site")}
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => signOut({ callbackUrl: "/" })}
          className="admin-sidebar-key flex-1 border-cream/30 bg-ink px-2 font-body text-xs font-bold text-cream/90 hover:border-brand hover:bg-brand-deep hover:text-surface"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          {text("خروج", "Sign out")}
        </Button>
      </div>
    </div>
  );

  return (
    <div
      dir={dir}
      className={cn(
        "admin-shell flex min-h-screen flex-col overflow-x-clip bg-cream text-ink lg:flex-row",
        isFa ? "font-body" : "[font-family:var(--font-grotesk),sans-serif]",
      )}
    >
      {/* ── سایدبار دسکتاپ ─────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-e border-border/50 bg-ink p-4 text-cream lg:flex xl:w-72">
        <div className="mb-4 border-b border-cream/15 pb-4">
          <p className="flex min-h-10 items-center">
            <ByteWordmark className="font-display text-2xl font-black tracking-[-0.075em] text-cream" />
          </p>
          <p className="mt-2 flex items-center gap-2 font-body text-xs font-bold text-mustard">
            <span aria-hidden className="h-px w-6 bg-brand" />
            {isCreator || mode === "editor"
              ? text("پنل کریتور", "Creator Panel")
              : text("اتاق فرمان مدیر اصلی", "Admin Control Room")}
          </p>
        </div>
        <NavLinks mode={mode} isFa={isFa} creatorEnabled={creatorEnabled && !isCreator} drafts={isCreator ? undefined : drafts} approvalCounts={approvalCounts} pendingComments={pendingComments} />
        {accountFooter}
      </aside>

      {/* ── نوار بالای موبایل و منو (<lg) ──────────────────────── */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border/50 bg-ink px-3 py-2 text-cream shadow-hard-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={text("باز کردن منوی مدیریت", "Open admin navigation")}
                className="admin-mobile-key border-muted-on-dark bg-ink text-cream hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
              >
                <Menu className="h-4 w-4" aria-hidden />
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
                <p className="mt-1 flex items-center gap-2 font-body text-xs font-bold text-mustard">
                  <span aria-hidden className="h-px w-5 bg-brand" />
                  {isCreator || mode === "editor"
                    ? text("پنل کریتور", "Creator Panel")
                    : text("پنل مدیریت بایت", "BYTE Admin")}
                </p>
              </SheetHeader>
              <NavLinks
                mode={mode}
                isFa={isFa}
                creatorEnabled={creatorEnabled && !isCreator}
                drafts={isCreator ? undefined : drafts}
                approvalCounts={approvalCounts}
                pendingComments={pendingComments}
                onNavigate={() => setMobileMenuOpen(false)}
              />
              {accountFooter}
            </SheetContent>
          </Sheet>
          <p className="flex items-center gap-2">
            <ByteWordmark className="font-display text-xl font-black tracking-[-0.075em] text-cream" />
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <PanelLangToggle tone="dark" />
          <Button
            asChild
            variant="outline"
            size="icon-sm"
            className="admin-mobile-key border-muted-on-dark bg-ink text-cream/90 hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
          >
            <Link href="/" aria-label={text("مشاهده سایت", "View site")} title={text("مشاهده سایت", "View site")}>
              <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => signOut({ callbackUrl: "/" })}
            aria-label={text("خروج", "Sign out")}
            title={text("خروج", "Sign out")}
            className="admin-mobile-key border-muted-on-dark bg-ink text-cream/90 hover:border-brand hover:bg-brand-deep hover:text-surface"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {/* ── محتوای اصلی + نوار سیستم ───────────────── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="admin-system-strip border-b border-border/50 bg-ink px-4 py-2 text-cream md:px-6">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 font-body text-xs font-bold">
            <span aria-hidden className="size-2 bg-mustard" />
            <span>{text("پنل مدیریت بایت", "ADMIN.SYS")}</span>
            <span aria-hidden className="text-cream/40">·</span>
            <span className="text-muted-on-dark">
              {isCreator || mode === "editor"
                ? text("پنل کریتور", "CREATOR PANEL")
                : text("اتاق فرمان", "CONTROL ROOM")}
            </span>
            <div className="ms-auto flex items-center gap-2">
              <Badge variant="outline" size="xs" className="hidden border-cream/30 bg-ink font-body text-cream sm:inline-flex">
                {roleLabel}
              </Badge>
              <PanelLangToggle tone="dark" className="hidden lg:inline-flex" />
            </div>
          </div>
        </div>
        <main id="admin-main" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl p-4 md:p-6">{children}</div>
        </main>
        <footer className="border-t border-line px-4 py-2.5">
          <p className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 font-body text-xs text-ink-soft">
            <span>{text("پنل مدیریت بایت · نمای روشن", "BYTE Admin · Force-light")}</span>
            <span aria-hidden>·</span>
            <span>{text("نقش:", "Role:")} {roleLabel}</span>
            <span dir="ltr" className="ms-auto font-mono text-[10px] uppercase tracking-wider">BYTE CMS v1.0</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
