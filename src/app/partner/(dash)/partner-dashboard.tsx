"use client";

/**
 * PHASE 3A-UX — approved-partner dashboard, four visible sections:
 *   a. profile summary (businessName, logo, bio, verticals, commission)
 *   b. quick stats (product/recipe counts + approval badge, links to lists)
 *   c. public profile link (/partners/[slug]) + copy button
 *   d. quick actions (submit product / submit recipe)
 * Counts arrive server-rendered (db _count + approval-filtered); full item
 * management lives on /partner/products and /partner/recipes.
 */

import { useState } from "react";
import Link from "next/link";
import { Check, ChefHat, Copy, ExternalLink, Package, Plus, Truck } from "lucide-react";
import type { PartnerSalesSummary } from "@/lib/repositories/shop-fulfillments";
import { useLanguage } from "@/context/language-context";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type PartnerProfile = {
  id: string;
  businessName: string;
  slug: string;
  bioFa: string | null;
  bioEn: string | null;
  logoUrl: string | null;
  website: string | null;
  instagram: string | null;
  commissionRate: number;
  isTrusted: boolean;
  verticals: { id: string; nameFa: string; nameEn: string }[];
};

type Counts = {
  products: number;
  recipes: number;
  approvedProducts: number;
  approvedRecipes: number;
  /** P2 — the stats row shows the approval split honestly */
  pendingProducts: number;
  pendingRecipes: number;
};

export function PartnerDashboard({
  partner,
  counts,
  sales,
}: {
  partner: PartnerProfile;
  counts: Counts;
  sales: PartnerSalesSummary;
}) {
  const { toast } = useToast();
  const { isFa } = useLanguage();
  const [copied, setCopied] = useState(false);
  const publicPath = `/partners/${partner.slug}`;

  async function copyLink() {
    const url = `${window.location.origin}${publicPath}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({ title: "Link copied · لینک کپی شد", description: url });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Copy failed", description: url, variant: "destructive" });
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6" dir={isFa ? "rtl" : "ltr"}>
      <p dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">
        BYTE · PARTNER PANEL
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-3xl font-bold">{partner.businessName}</h1>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* ---------- a. profile summary ---------- */}
        <section aria-label="profile summary" className="surface-raised p-5 lg:col-span-2">
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            پروفایل · PROFILE
          </h2>
          <div className="mt-3 flex flex-wrap items-start gap-4">
            {partner.logoUrl ? (
              <img src={partner.logoUrl} alt={partner.businessName} className="h-16 w-16 border-2 border-border object-cover" />
            ) : (
              <span aria-hidden className="flex h-16 w-16 items-center justify-center border-2 border-border bg-cream font-display text-2xl font-bold">
                {partner.businessName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {partner.isTrusted && (
                  <span className="border-2 border-border bg-mustard px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">trusted</span>
                )}
                <span className="border-2 border-leaf-deep bg-leaf/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-leaf-deep">
                  commission {partner.commissionRate}%
                </span>
              </div>
              <p dir="rtl" className="mt-2 text-sm leading-6 text-ink-soft">{partner.bioFa ?? "—"}</p>
              <p className="font-mono text-xs leading-5 text-ink-soft">{partner.bioEn ?? "—"}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {partner.verticals.map((v) => (
                  <span key={v.id} className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-ink-soft">
                    {v.nameEn} · {v.nameFa}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- b. quick stats ---------- */}
        <section aria-label="quick stats" className="space-y-3">
          <Link
            href="/partner/products"
            className="group block surface-raised p-4 hover-lift"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                محصولات من · My Products
              </span>
              <Package className="h-4 w-4 text-brand-deep" aria-hidden />
            </div>
            <p className="mt-1 font-display text-2xl font-bold">{counts.products}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-leaf-deep">
              {counts.approvedProducts} approved · <span className="text-crust">{counts.pendingProducts} pending</span>
            </p>
          </Link>
          <Link
            href="/partner/recipes"
            className="group block surface-raised p-4 hover-lift"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                دستورهای من · My Recipes
              </span>
              <ChefHat className="h-4 w-4 text-brand-deep" aria-hidden />
            </div>
            <p className="mt-1 font-display text-2xl font-bold">{counts.recipes}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-leaf-deep">
              {counts.approvedRecipes} approved · <span className="text-crust">{counts.pendingRecipes} pending</span>
            </p>
          </Link>
          <div className="surface-raised p-4">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              وضعیت تأیید · Approval Status
            </span>
            <p className="mt-1.5">
              <span className="border-2 border-leaf-deep bg-leaf/10 px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-leaf-deep">
                approved · تأیید شده
              </span>
            </p>
          </div>
          <Link
            href="/partner/orders"
            className="group block surface-raised bg-cream p-4 hover-lift"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                سفارش‌ها و فروش · Orders &amp; Sales
              </span>
              <Truck className="h-4 w-4 text-brand-deep" aria-hidden />
            </div>
            <p className="mt-1 font-display text-2xl font-bold">
              {Number(sales.netPayoutToman).toLocaleString("en-US")}{" "}
              <span className="font-mono text-xs font-bold text-ink-soft">T</span>
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-leaf-deep">
              {sales.totalOrders} orders ·{" "}
              <span className="text-brand-deep">{sales.pendingFulfillmentCount} to ship</span>
            </p>
          </Link>
        </section>

        {/* ---------- c. public profile link ---------- */}
        <section
          aria-label="public profile"
          className="border-2 border-border bg-cream p-5 shadow-hard lg:col-span-2"
        >
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            پروفایل عمومی شما · Your Public Profile
          </h2>
          <p dir="rtl" className="mt-2 text-sm font-semibold">
            این لینک فروشگاه شماست — می‌توانید آن را برای مشتریان خود بفرستید
          </p>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            This is your shop link — share it with your customers.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href={publicPath}
              target="_blank"
              className="min-w-0 flex-1 surface-raised-sm px-3 py-2.5 font-mono text-xs font-bold text-brand-deep hover:text-brand"
            >
              {publicPath}
            </Link>
            <a
              href={publicPath}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[42px] items-center gap-1.5 border-2 border-border bg-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              view
            </a>
            <button
              type="button"
              onClick={() => void copyLink()}
              aria-label="copy public profile link"
              className={cn(
                "flex min-h-[42px] items-center gap-1.5 border-2 border-border px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm transition-colors",
                copied ? "border-leaf-deep bg-leaf/20 text-leaf-deep" : "bg-mustard text-ink-on-accent hover:bg-brand-deep hover:text-cream",
              )}
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied ? "copied" : "copy"}
            </button>
          </div>
        </section>

        {/* ---------- d. quick actions ---------- */}
        <section aria-label="quick actions" className="space-y-3">
          <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            دسترسی سریع · Quick Actions
          </h2>
          <Link
            href="/partner/products/new"
            className="flex min-h-[56px] items-center gap-2 border-2 border-border bg-brand px-4 font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" aria-hidden />
            ثبت محصول جدید · Submit New Product
          </Link>
          <Link
            href="/partner/recipes/new"
            className="flex min-h-[56px] items-center gap-2 border-2 border-border bg-cream px-4 font-mono text-xs font-bold uppercase tracking-widest text-ink shadow-hard hover:bg-surface"
          >
            <Plus className="h-4 w-4" aria-hidden />
            ثبت دستور جدید · Submit New Recipe
          </Link>
        </section>
      </div>

      <p className="mt-6 font-mono text-[10px] leading-5 text-ink-soft">
        rule: editing an approved item re-submits it for review · قاعده: هر ویرایش، مورد را به حالت بررسی برمی‌گرداند
      </p>
    </div>
  );
}
