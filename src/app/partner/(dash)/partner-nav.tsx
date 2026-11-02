"use client";

/**
 * PartnerNav (PHASE 3A-UX) — retro top-nav for the partner area:
 * dashboard, my products, my recipes, public profile (approved only —
 * pending/rejected/suspended profiles 404 by design), logout.
 * Active state via pathname; logout uses next-auth signOut (CSRF-safe),
 * not a bare GET to /api/auth/signout.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { ChefHat, ExternalLink, Handshake, LayoutDashboard, LogOut, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";

const LINKS = [
  { href: "/partner", labelFa: "داشبورد", labelEn: "Dashboard", icon: LayoutDashboard },
  { href: "/partner/products", labelFa: "محصولات من", labelEn: "My Products", icon: Package },
  { href: "/partner/recipes", labelFa: "دستورهای من", labelEn: "My Recipes", icon: ChefHat },
] as const;

export function PartnerNav({ slug, status }: { slug: string | null; status: string | null }) {
  const pathname = usePathname();
  const { isFa, dir } = useLanguage();
  const isActive = (href: string) =>
    href === "/partner" ? pathname === "/partner" : pathname.startsWith(href);
  const publicUrl = slug ? `/partners/${slug}` : null;

  return (
    <nav dir={dir} aria-label={isFa ? "بخش‌های پنل همکار" : "Partner sections"} className="border-b-2 border-ink bg-ink text-cream">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-1 px-3 py-2 sm:px-6">
        <span className="me-3 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-mustard">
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
                "flex min-h-[38px] items-center gap-1.5 border-2 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                isActive(l.href)
                  ? "border-cream bg-cream text-ink"
                  : "border-transparent text-cream/70 hover:border-cream/60 hover:text-cream",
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
            className="flex min-h-[38px] items-center gap-1.5 border-2 border-transparent px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cream/70 transition-colors hover:border-cream/60 hover:text-cream"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {isFa ? "پروفایل عمومی" : "Public profile"}
          </a>
        )}
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: "/" })}
          aria-label={isFa ? "خروج از حساب" : "Sign out"}
          className="ms-auto flex min-h-[38px] items-center gap-1.5 border-2 border-transparent px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cream/70 transition-colors hover:border-brand hover:text-brand"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {isFa ? "خروج" : "Sign out"}
        </button>
      </div>
    </nav>
  );
}
