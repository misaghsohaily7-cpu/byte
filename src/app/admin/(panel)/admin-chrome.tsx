"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Settings,
  BadgeCheck,
  BarChart3,
  ChefHat,
  Crown,
  ExternalLink,
  Gift,
  Handshake,
  LayoutDashboard,
  LayoutList,
  ListVideo,
  LogOut,
  FileJson,
  MessageSquare,
  Newspaper,
  Package,
  ReceiptText,
  SlidersHorizontal,
  Shapes,
  ShieldCheck,
  Tags,
  UserRound,
  Users,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { navModeFor, type NavMode } from "@/lib/influencer-access";
import { approvalBadgeCount, type AdminApprovalCounts } from "@/lib/admin-approval-badges";

/**
 * AdminChrome (R4a) — the shared BYTE shell: DARK INK sidebar + CREAM content
 * area, with the public site's square frames, six-color mark, mustard state,
 * and hard-shadow key motion. dir=ltr regardless of the html-level FA default.
 *
 * Responsive: fixed sidebar ≥lg; on small screens a horizontal scrollable
 * nav strip replaces it (40px+ touch targets). R4b/R4c destinations are
 * visible but disabled with a phase chip — honest roadmap, no dead links.
 */

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  phase?: string;
  /** D2 — server-rendered draft badge source (single grouped query). */
  draftKey?: "recipes" | "articles" | "products";
};

/**
 * D2 GROUPED SIDEBAR — four kickers over the same destinations/roles.
 * OWNERS is admin-only (same rule as before); a kicker with zero visible
 * items never renders, so editors see WORKSPACE/MODERATION/REGISTRIES.
 * Editors still get the trimmed item set (EDITOR_NAV below).
 */
const NAV_GROUPS: { kicker: string; items: NavItem[] }[] = [
  {
    kicker: "WORKSPACE",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, enabled: true },
      { href: "/admin/content", label: "Content", icon: LayoutList, enabled: true },
      { href: "/admin/recipes", label: "Recipes", icon: ChefHat, enabled: true, draftKey: "recipes" },
      { href: "/admin/articles", label: "Articles", icon: Newspaper, enabled: true, draftKey: "articles" },
      { href: "/admin/playlists", label: "Playlists", icon: ListVideo, enabled: true },
      { href: "/admin/products", label: "Products", icon: Package, enabled: true, draftKey: "products" },
    ],
  },
  {
    kicker: "MODERATION",
    items: [
      { href: "/admin/approvals", label: "Approvals", icon: BadgeCheck, enabled: true },
      { href: "/admin/verifications", label: "Verifications", icon: ShieldCheck, enabled: true },
      { href: "/admin/comments", label: "Comments", icon: MessageSquare, enabled: true },
      { href: "/admin/partners", label: "Partners", icon: Handshake, enabled: true },
    ],
  },
  {
    kicker: "REGISTRIES",
    items: [
      { href: "/admin/ingredients", label: "Ingredients", icon: Shapes, enabled: true },
      { href: "/admin/tags", label: "Tags", icon: Tags, enabled: true },
      { href: "/admin/import", label: "Import", icon: FileJson, enabled: true },
      { href: "/admin/media", label: "Media", icon: Wand2, enabled: true },
    ],
  },
  {
    kicker: "OWNERS",
    items: [
      { href: "/admin/settings", label: "Settings", icon: Settings, enabled: true },
      { href: "/admin/club", label: "BYTE CLUB access", icon: SlidersHorizontal, enabled: true },
      { href: "/admin/users", label: "Users", icon: Users, enabled: true },
      { href: "/admin/members", label: "Members", icon: Crown, enabled: true },
      { href: "/admin/payments", label: "Payment queue", icon: ReceiptText, enabled: true },
    ],
  },
];

/**
 * I2 — CREATOR DECK. An influencer only ever sees these three destinations;
 * everything else /admin is redirected away by the proxy guard. Deliberately
 * plain language (no CMS jargon) and no draft badges (their own counts live
 * in the dashboard cards).
 */
const CREATOR_NAV: NavItem[] = [
  { href: "/admin/creator", label: "Dashboard", icon: LayoutDashboard, enabled: true },
  { href: "/admin/creator/analytics", label: "Analytics", icon: BarChart3, enabled: true },
  { href: "/admin/creator/recipes", label: "My Recipes", icon: ChefHat, enabled: true },
  { href: "/admin/creator/referrals", label: "Referrals", icon: Gift, enabled: true },
  { href: "/admin/creator/profile", label: "My Profile", icon: UserRound, enabled: true },
];

/**
 * Editors can author recipes and manage their own thematic collections. Only
 * admins can use global registries, moderation, imports, or other content
 * management areas.
 */
const EDITOR_NAV = new Set(["/admin/recipes", "/admin/playlists"]);

/**
 * PendingBadge (R5a item 4) — hidden-comment count next to the Comments
 * nav item. Fetches the counts scope once per admin mount and re-fetches
 * when the moderation client dispatches byte:comments-updated. Renders
 * nothing at zero (and until the first count lands) — honest, no jank.
 */
function PendingBadge() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/comments?scope=counts", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { counts?: { hidden?: number } };
          if (alive) setN(data.counts?.hidden ?? 0);
        }
      } catch {
        /* badge is best-effort */
      }
    };
    void load();
    window.addEventListener("byte:comments-updated", load);
    return () => {
      alive = false;
      window.removeEventListener("byte:comments-updated", load);
    };
  }, []);
  if (n === null || n <= 0) return null;
  return (
    <span
      aria-label={`${n} comments pending moderation`}
      className="ml-auto shrink-0 bg-brand px-1.5 py-px font-mono text-[9px] font-bold leading-4 text-ink"
    >
      {n}
    </span>
  );
}

function ApprovalBadges({
  href,
  counts,
}: {
  href: string;
  counts: AdminApprovalCounts | null;
}) {
  const destination = href === "/admin/partners" ? "partners" : "approvals";
  const n = approvalBadgeCount(destination, counts);
  if (n <= 0) return null;
  const label = href === "/admin/partners"
    ? `${n} partner applications pending review`
    : `${n} recipes or products pending approval`;
  return (
    <span
      aria-label={label}
      className="ml-auto shrink-0 bg-brand px-1.5 py-px font-mono text-[9px] font-bold leading-4 text-ink"
    >
      {n}
    </span>
  );
}

function useApprovalCounts(enabled: boolean) {
  const [counts, setCounts] = useState<AdminApprovalCounts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/approvals?scope=counts", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { counts?: AdminApprovalCounts };
          if (alive) setCounts(data.counts ?? {});
        }
      } catch {
        /* best-effort badge refresh */
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 60_000);
    window.addEventListener("byte:approvals-updated", load);
    return () => {
      alive = false;
      window.clearInterval(interval);
      window.removeEventListener("byte:approvals-updated", load);
    };
  }, [enabled]);
  return counts;
}

function NavLinkItem({
  item,
  compact,
  drafts,
  approvalCounts,
}: {
  item: NavItem;
  compact: boolean;
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  approvalCounts: AdminApprovalCounts | null;
}) {
  const pathname = usePathname();
  const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
  const Icon = item.icon;
  const draftN = item.draftKey ? (drafts?.[item.draftKey] ?? 0) : 0;
  const inner = (
    <>
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span className={cn("font-mono text-[11px] font-bold uppercase tracking-wider", compact && "whitespace-nowrap")}>
        {item.label}
      </span>
      {!item.enabled && item.phase && (
        <span className="ml-auto shrink-0 border border-current px-1 py-px font-mono text-[8px] leading-none opacity-70">
          {item.phase}
        </span>
      )}
      {/* D2: draft counts ride server props (mustard) so they differ from
          the live pending badges (brand) — honest visual split. */}
      {draftN > 0 && (
        <span
          aria-label={`${draftN} drafts`}
          className="ml-auto shrink-0 bg-mustard px-1.5 py-px font-mono text-[9px] font-bold leading-4 text-ink-on-accent"
        >
          {draftN}
        </span>
      )}
      {item.href === "/admin/comments" && <PendingBadge />}
      {(item.href === "/admin/approvals" || item.href === "/admin/partners") && (
        <ApprovalBadges href={item.href} counts={approvalCounts} />
      )}
    </>
  );
  const base = cn(
    "admin-nav-link pressable-sm flex min-h-[40px] items-center gap-2 border-2 px-2.5 py-1.5",
    compact && "shrink-0",
    active
      ? "nav-item-active border-mustard bg-mustard text-ink shadow-hard-xs"
      : "border-transparent text-cream/80 hover:border-mustard hover:bg-cream hover:text-ink",
    !item.enabled && "pointer-events-none cursor-not-allowed opacity-40",
  );
  if (!item.enabled) {
    return (
      <span className={base} aria-disabled="true" title={`Ships in ${item.phase}`}>
        {inner}
      </span>
    );
  }
  return (
    <Link href={item.href} className={base} aria-current={active ? "page" : undefined}>
      {inner}
    </Link>
  );
}

function NavLinks({
  compact = false,
  mode,
  creatorEnabled = false,
  drafts,
  approvalCounts,
}: {
  compact?: boolean;
  mode: NavMode;
  creatorEnabled?: boolean;
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  approvalCounts: AdminApprovalCounts | null;
}) {
  /* Creator-only accounts get ONLY the creator deck. Editors/admins keep the
     WORKSPACE/MODERATION/REGISTRIES/OWNERS groups (editors trimmed to the
     requirePanel-accessible set). */
  const groups =
    mode === "creator"
      ? [{ kicker: "CREATOR", items: CREATOR_NAV }]
      : [
          ...NAV_GROUPS.map((g) => ({
          ...g,
          items: g.items.filter((item) => mode === "admin" || EDITOR_NAV.has(item.href)),
          })).filter((g) => g.items.length > 0),
          ...(creatorEnabled ? [{ kicker: "CREATOR", items: CREATOR_NAV }] : []),
        ];

  if (compact) {
    /* mobile strip stays FLAT (kickers would eat the row height) */
    return (
      <nav aria-label="Admin sections" className="flex flex-wrap items-center gap-1">
        {groups.flatMap((g) => g.items).map((item) => (
          <NavLinkItem key={item.href} item={item} compact drafts={drafts} approvalCounts={approvalCounts} />
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Admin sections" className="flex flex-col">
      {groups.map((g) => (
        <div key={g.kicker} className="mb-1">
          <p className="flex items-center gap-2 px-2.5 pb-1 pt-3 font-mono text-[9px] font-bold uppercase tracking-[0.3em] text-muted-on-dark">
            <span aria-hidden className="size-1.5 bg-mustard" /> {g.kicker}
          </p>
          <div className="flex flex-col gap-1">
            {g.items.map((item) => (
              <NavLinkItem key={item.href} item={item} compact={false} drafts={drafts} approvalCounts={approvalCounts} />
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
  /** D2 — server-rendered draft counts for the sidebar badges (one query). */
  drafts?: Partial<Record<"recipes" | "articles" | "products", number>>;
  children: React.ReactNode;
}) {
  /* D5 — ADMIN ISOLATION: strip any public vertical theme leaked onto <html>
     by the site's VerticalThemeSync (SPA navigation keeps the attribute), so
     the panel never inherits world colors. */
  useEffect(() => {
    document.documentElement.removeAttribute("data-vertical");
  }, []);
  /* P2 — the chrome already receives the LIVE role from the (panel) layout;
     Creator-only accounts get the creator deck; creator-enabled staff also see it. */
  const mode = navModeFor(role, creatorEnabled);
  const isCreator = mode === "creator";
  const approvalCounts = useApprovalCounts(role === "admin");
  return (
    <div
      dir="ltr"
      className="admin-shell flex min-h-screen flex-col bg-cream text-ink lg:flex-row [font-family:var(--font-grotesk),sans-serif]"
    >
      {/* ── dark ink sidebar (≥lg) ─────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r-2 border-ink bg-ink p-4 text-cream lg:flex xl:w-72">
        <div className="mb-5 border-b-2 border-cream/20 pb-4">
          <p className="flex min-h-12 items-center font-mono text-sm font-bold tracking-widest">
            <ByteWordmark className="font-display text-2xl font-black tracking-[-0.075em] text-cream" />
          </p>
          <p className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-on-dark">
            <span aria-hidden className="h-px w-6 bg-brand" />
            {isCreator ? "creator studio" : "content control room"}
          </p>
        </div>
        <NavLinks mode={mode} creatorEnabled={creatorEnabled && !isCreator} drafts={isCreator ? undefined : drafts} approvalCounts={approvalCounts} />
        <div className="mt-auto space-y-3 pt-4">
          <div className="border-2 border-cream/25 bg-cream/5 p-2.5">
            <p className="truncate font-mono text-[11px] font-bold">{userName || "staff"}</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-on-dark">role: {role}</p>
          </div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-cream/40">BYTE · CONTROL PANEL</p>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="admin-sidebar-key flex min-h-[38px] flex-1 items-center justify-center gap-1.5 border-2 border-cream/30 px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cream/90 hover:border-mustard hover:bg-mustard hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View site
            </a>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="admin-sidebar-key flex min-h-[38px] flex-1 items-center justify-center gap-1.5 border-2 border-cream/30 px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cream/90 hover:border-brand hover:bg-brand hover:text-surface"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* ── mobile top bar (<lg) ───────────────────────────────── */}
      <div className="sticky top-0 z-20 border-b-2 border-ink bg-ink p-2.5 text-cream shadow-hard lg:hidden">
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-widest">
            <ByteWordmark className="font-display text-xl font-black tracking-[-0.075em] text-cream" />
          </p>
          <div className="flex items-center gap-2">
            <a href="/" aria-label="View site" className="admin-mobile-key text-cream/90 hover:text-mustard">
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              aria-label="Sign out"
              className="admin-mobile-key text-cream/90 hover:text-brand"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
          <NavLinks compact mode={mode} creatorEnabled={creatorEnabled && !isCreator} drafts={isCreator ? undefined : drafts} approvalCounts={approvalCounts} />
      </div>

      {/* ── cream content area + footer strip (D2) ───────────────── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="admin-system-strip border-b-2 border-ink bg-ink px-4 py-2 text-cream md:px-6">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-[0.2em] sm:text-[10px]">
            <span aria-hidden className="size-2 bg-mustard" />
            <span>ADMIN.SYS</span>
            <span aria-hidden className="text-cream/40">·</span>
            <span className="text-muted-on-dark">{isCreator ? "CREATOR STUDIO" : "CONTROL ROOM"}</span>
            <span className="ms-auto hidden text-muted-on-dark sm:block">{role}</span>
          </div>
        </div>
        <main id="admin-main" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl p-4 md:p-6">{children}</div>
        </main>
        <footer className="border-t-2 border-ink px-4 py-2">
          <p className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
            <span dir="ltr">ADMIN · FORCE-LIGHT · DIR=LTR · FA FIELDS DIR=RTL</span>
            <span aria-hidden>·</span>
            <span>role: {role}</span>
            <span className="ms-auto">BYTE CMS v1.0</span>
          </p>
        </footer>
      </div>
    </div>
  );
}

