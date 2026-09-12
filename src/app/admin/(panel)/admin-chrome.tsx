"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Settings,
  BadgeCheck,
  ChefHat,
  Cookie,
  Crown,
  Database,
  ExternalLink,
  Handshake,
  LayoutDashboard,
  LayoutList,
  LogOut,
  FileJson,
  MessageSquare,
  Newspaper,
  Package,
  Shapes,
  Tags,
  Users,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * AdminChrome (R4a) — utilitarian shell: DARK INK sidebar + CREAM content
 * area, same design tokens as the public site (cream/ink/brand, hard
 * shadows, mono type) but ZERO retro decoration. dir=ltr regardless of the
 * html-level FA default.
 *
 * Responsive: fixed sidebar ≥lg; on small screens a horizontal scrollable
 * nav strip replaces it (44px+ touch targets). R4b/R4c destinations are
 * visible but disabled with a phase chip — honest roadmap, no dead links.
 */

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  phase?: string;
};

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, enabled: true },
  { href: "/admin/content", label: "Content", icon: LayoutList, enabled: true },
  { href: "/admin/recipes", label: "Recipes", icon: ChefHat, enabled: true },
  { href: "/admin/articles", label: "Articles", icon: Newspaper, enabled: true },
  { href: "/admin/products", label: "Products", icon: Package, enabled: true },
  { href: "/admin/approvals", label: "Approvals", icon: BadgeCheck, enabled: true },
  { href: "/admin/partners", label: "Partners", icon: Handshake, enabled: true },
  { href: "/admin/comments", label: "Comments", icon: MessageSquare, enabled: true },
  { href: "/admin/tags", label: "Tags", icon: Tags, enabled: true },
  { href: "/admin/ingredients", label: "Ingredients", icon: Shapes, enabled: true },
  { href: "/admin/registry", label: "Registry", icon: Database, enabled: true },
  { href: "/admin/import", label: "Import", icon: FileJson, enabled: true },
  { href: "/admin/media", label: "Media", icon: Wand2, enabled: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, enabled: true },
  { href: "/admin/users", label: "Users", icon: Users, enabled: true },
  { href: "/admin/members", label: "Members", icon: Crown, enabled: true },
];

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

/**
 * PartnerPendingBadge (PHASE 3A) — pending partner applications +
 * pending partner submissions, next to the Approvals nav item. Same
 * best-effort contract as PendingBadge: nothing renders at zero.
 */
function PartnerPendingBadge() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/approvals?scope=counts", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { counts?: { partners?: number; products?: number; recipes?: number } };
          const total = (data.counts?.partners ?? 0) + (data.counts?.products ?? 0) + (data.counts?.recipes ?? 0);
          if (alive) setN(total);
        }
      } catch {
        /* badge is best-effort */
      }
    };
    void load();
    // PHASE 3A-UX — light "new submission" notification: the badge refreshes
    // every 60s while an admin sits on any panel page (no toast, by design —
    // the number appearing IS the notification).
    const interval = window.setInterval(() => void load(), 60_000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, []);
  if (n === null || n <= 0) return null;
  return (
    <span
      aria-label={`${n} partner items pending review`}
      className="ml-auto shrink-0 bg-brand px-1.5 py-px font-mono text-[9px] font-bold leading-4 text-ink"
    >
      {n}
    </span>
  );
}

function NavLinks({ compact = false, isAdmin }: { compact?: boolean; isAdmin: boolean }) {
  const pathname = usePathname();
  /* P2 role panels — editors get EXACTLY Content / Approvals / Registry.
     Everything else (dashboard, per-type lists, partners, users, members,
     comments, tags, ingredients, import, media, settings) is admin-only
     nav; those pages additionally 403 and their APIs enforce independently. */
  const EDITOR_NAV = new Set(["/admin/content", "/admin/approvals", "/admin/registry"]);
  const items = NAV.filter((item) => isAdmin || EDITOR_NAV.has(item.href));
  return (
    <nav aria-label="Admin sections" className={cn(compact ? "flex items-center gap-1 overflow-x-auto" : "flex flex-col gap-1")}>
      {items.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const Icon = item.icon;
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
            {item.href === "/admin/comments" && <PendingBadge />}
            {item.href === "/admin/approvals" && <PartnerPendingBadge />}
          </>
        );
        const base = cn(
          "flex min-h-[36px] items-center gap-2 border-2 px-2.5 py-1.5 transition-colors",
          compact && "shrink-0",
          active
            ? "border-cream bg-cream text-ink"
            : "border-transparent text-cream/80 hover:border-cream/40 hover:text-cream",
          !item.enabled && "cursor-not-allowed opacity-40",
        );
        if (!item.enabled) {
          return (
            <span key={item.href} className={base} aria-disabled="true" title={`Ships in ${item.phase}`}>
              {inner}
            </span>
          );
        }
        return (
          <Link key={item.href} href={item.href} className={base} aria-current={active ? "page" : undefined}>
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminChrome({
  userName,
  role,
  children,
}: {
  userName: string;
  role: string;
  children: React.ReactNode;
}) {
  /* P2 — the chrome already receives the LIVE role from the (panel) layout;
     anything that is not admin gets the trimmed editor deck. */
  const isAdmin = role === "admin";
  return (
    <div
      dir="ltr"
      className="flex min-h-screen flex-col bg-cream text-ink lg:flex-row [font-family:var(--font-grotesk),sans-serif]"
    >
      {/* ── dark ink sidebar (≥lg) ─────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r-2 border-ink bg-ink p-4 text-cream lg:flex">
        <div className="mb-6">
          <p className="font-mono text-sm font-bold tracking-widest">
            BYTE<span className="text-brand">{"//"}</span>ADMIN
          </p>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-cream/50">
            content control room
          </p>
        </div>
        <NavLinks isAdmin={isAdmin} />
        <div className="mt-auto space-y-3 pt-4">
          <div className="border border-cream/25 p-2">
            <p className="truncate font-mono text-[11px] font-bold">{userName || "staff"}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-cream/50">role: {role}</p>
          </div>
          <p className="text-[10px] text-ink-soft/50">v1.0</p>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="flex min-h-[36px] flex-1 items-center gap-1.5 border-2 border-transparent px-2 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cream/80 hover:border-cream/40 hover:text-cream"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View site
            </a>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="flex min-h-[36px] flex-1 items-center gap-1.5 border-2 border-transparent px-2 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-cream/80 hover:border-brand hover:text-brand"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* ── mobile top bar (<lg) ───────────────────────────────── */}
      <div className="sticky top-0 z-20 border-b-2 border-ink bg-ink p-2.5 text-cream lg:hidden">
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-widest">
            <Cookie className="h-4 w-4 text-brand" aria-hidden />
            BYTE<span className="text-brand">{"//"}</span>ADMIN
          </p>
          <div className="flex items-center gap-2">
            <a href="/" aria-label="View site" className="p-1.5 text-cream/80 hover:text-cream">
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              aria-label="Sign out"
              className="p-1.5 text-cream/80 hover:text-brand"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        <NavLinks compact isAdmin={isAdmin} />
      </div>

      {/* ── cream content area ─────────────────────────────────── */}
      <main id="admin-main" className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}
