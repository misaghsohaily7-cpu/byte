"use client";

/**
 * PartnerNav (PHASE 3A-UX) — retro top-nav for the partner area.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { ChefHat, ExternalLink, Handshake, LayoutDashboard, LogOut, Package, ShieldCheck, Truck } from "lucide-react";
import { PanelLangToggle } from "@/components/admin/panel-lang-toggle";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";

const LINKS = [
  { href: "/partner/panel", labelFa: "داشبورد", labelEn: "Dashboard", icon: LayoutDashboard },
  { href: "/partner/orders", labelFa: "سفارش‌ها", labelEn: "Orders", icon: Truck },
  { href: "/partner/products", labelFa: "محصولات من", labelEn: "My Products", icon: Package },
  { href: "/partner/recipes", labelFa: "دستورهای من", labelEn: "My Recipes", icon: ChefHat },
] as const;

export function PartnerNav({
  slug,
  status,
  isAdmin = false,
}: {
  slug: string | null;
  status: string | null;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const { isFa, dir } = useLanguage();
  const isActive = (href: string) =>
    href === "/partner/panel"
      ? pathname === "/partner" || pathname === "/partner/panel"
      : pathname.startsWith(href);
  const publicUrl = slug ? `/partners/${slug}` : null;

  return (
    <nav dir={dir} aria-label={isFa ? "بخش‌های پنل همکار" : "Partner sections"} className="border-b border-border/50 bg-ink text-cream">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-1.5 px-3 py-2 sm:px-6">
        <span className={cn("me-3 inline-flex items-center gap-1.5 font-bold text-mustard", isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-[0.2em]")}>
          <Handshake className="h-4 w-4" aria-hidden />
          {isFa ? "پنل همکار" : "PARTNER.SYS"}
        </span>
        {LINKS.map((l) => {
          const Icon = l.icon;
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={cn(
                "flex min-h-[38px] items-center gap-1.5 rounded-base border-2 px-2.5 py-1.5 font-bold transition-colors",
                isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-wider",
                isActive(l.href)
                  ? "border-cream bg-cream text-ink"
                  : "border-transparent text-cream/75 hover:border-cream/60 hover:text-cream",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {isFa ? l.labelFa : l.labelEn}
            </Link>
          );
        })}
        {status === "approved" && publicUrl && (
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex min-h-[38px] items-center gap-1.5 rounded-base border-2 border-transparent px-2.5 py-1.5 font-bold text-cream/75 transition-colors hover:border-cream/60 hover:text-cream",
              isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-wider",
            )}
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {isFa ? "پروفایل عمومی" : "Public profile"}
          </a>
        )}
        <div className="ms-auto flex items-center gap-1.5">
          <PanelLangToggle tone="dark" />
          {isAdmin && (
            <Link
              href="/admin"
              className="flex min-h-[38px] items-center gap-1.5 rounded-base border-2 border-mustard bg-mustard px-2.5 py-1.5 font-body text-xs font-bold text-ink-on-accent"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {isFa ? "بازگشت به پنل مدیر" : "Admin panel"}
            </Link>
          )}
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/" })}
            aria-label={isFa ? "خروج از حساب" : "Sign out"}
            className={cn(
              "flex min-h-[38px] items-center gap-1.5 rounded-base border-2 border-transparent px-2.5 py-1.5 font-bold text-cream/75 transition-colors hover:border-brand hover:text-brand",
              isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-wider",
            )}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {isFa ? "خروج" : "Sign out"}
          </button>
        </div>
      </div>
    </nav>
  );
}
