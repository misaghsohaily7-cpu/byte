"use client";

/**
 * PHASE 3A — approved-partner dashboard: profile summary, my products,
 * my recipes. Lists load from /api/partner/* (requirePartner boundary —
 * the page is UX, the API is the gate). Editing/deleting re-submits the
 * item to moderation (approvalStatus → pending).
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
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

type OwnProduct = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  approvalStatus: string;
  priceFa: string | null;
  image: string | null;
};

type OwnRecipe = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  approvalStatus: string;
  image: string | null;
};

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved"
      ? "border-leaf-deep bg-leaf/10 text-leaf-deep"
      : status === "pending"
        ? "border-brand bg-brand/10 text-brand-deep"
        : "border-crust bg-crust/10 text-crust";
  return (
    <span className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", tone)}>
      {status}
    </span>
  );
}

export function PartnerDashboard({ partner }: { partner: PartnerProfile }) {
  const { toast } = useToast();
  const [products, setProducts] = useState<OwnProduct[] | null>(null);
  const [recipes, setRecipes] = useState<OwnRecipe[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, rRes] = await Promise.all([
      fetch("/api/partner/products", { cache: "no-store" }),
      fetch("/api/partner/recipes", { cache: "no-store" }),
    ]);
    if (pRes.ok) setProducts(((await pRes.json()) as { products?: OwnProduct[] }).products ?? []);
    else setProducts([]);
    if (rRes.ok) setRecipes(((await rRes.json()) as { recipes?: OwnRecipe[] }).recipes ?? []);
    else setRecipes([]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function deleteItem(kind: "products" | "recipes", id: string) {
    if (!window.confirm("Delete? این مورد حذف می‌شود.")) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/partner/${kind}/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: "Deleted" });
        await load();
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
        {"// PARTNER.SYS"}
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-3xl font-bold">{partner.businessName}</h1>

      {/* 1 — profile summary */}
      <section className="mt-6 border-2 border-ink bg-surface p-5 shadow-hard">
        <div className="flex flex-wrap items-start gap-4">
          {partner.logoUrl ? (
            <img src={partner.logoUrl} alt={partner.businessName} className="h-16 w-16 border-2 border-ink object-cover" />
          ) : (
            <span aria-hidden className="flex h-16 w-16 items-center justify-center border-2 border-ink bg-cream font-display text-2xl font-bold">
              {partner.businessName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                /partners/{partner.slug}
              </span>
              {partner.isTrusted && (
                <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">trusted</span>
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
                  {v.nameEn}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2 — my products */}
      <section className="mt-6 border-2 border-ink bg-surface p-5 shadow-hard">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">
            محصولات من · MY PRODUCTS {products ? `(${products.length})` : ""}
          </h2>
          <Button asChild className="min-h-[34px] border-2 border-ink bg-brand px-3 font-mono text-[10px] font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep">
            <Link href="/partner/products/new">
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Submit new product
            </Link>
          </Button>
        </div>
        {products === null ? (
          <p className="mt-3 font-mono text-xs text-ink-soft"><LoaderCircle className="inline h-3.5 w-3.5 animate-spin" aria-hidden /> loading…</p>
        ) : products.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-ink-soft">no products yet — محصولی ثبت نشده</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {products.map((p) => (
              <li key={p.id} className="flex min-h-[44px] flex-wrap items-center gap-2 border-2 border-line bg-cream px-3 py-2">
                <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">{p.nameFa}</span>
                <span dir="ltr" className="hidden font-mono text-[10px] text-ink-soft sm:block">{p.nameEn}</span>
                <StatusBadge status={p.approvalStatus} />
                <Link href={`/partner/products/${p.id}/edit`} className="border-2 border-ink bg-surface px-2 py-1 font-mono text-[9px] font-bold uppercase shadow-hard-sm">
                  edit
                </Link>
                <button
                  type="button"
                  aria-label={`delete ${p.nameEn}`}
                  disabled={busy === p.id}
                  onClick={() => void deleteItem("products", p.id)}
                  className="p-1 text-brand-deep hover:text-brand disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3 — my recipes */}
      <section className="mt-6 border-2 border-ink bg-surface p-5 shadow-hard">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">
            دستورهای من · MY RECIPES {recipes ? `(${recipes.length})` : ""}
          </h2>
          <Button asChild className="min-h-[34px] border-2 border-ink bg-brand px-3 font-mono text-[10px] font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep">
            <Link href="/partner/recipes/new">
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Submit new recipe
            </Link>
          </Button>
        </div>
        {recipes === null ? (
          <p className="mt-3 font-mono text-xs text-ink-soft"><LoaderCircle className="inline h-3.5 w-3.5 animate-spin" aria-hidden /> loading…</p>
        ) : recipes.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-ink-soft">no recipes yet — دستوری ثبت نشده</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {recipes.map((r) => (
              <li key={r.id} className="flex min-h-[44px] flex-wrap items-center gap-2 border-2 border-line bg-cream px-3 py-2">
                <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">{r.titleFa}</span>
                <span dir="ltr" className="hidden font-mono text-[10px] text-ink-soft sm:block">{r.titleEn}</span>
                <StatusBadge status={r.approvalStatus} />
                <Link href={`/partner/recipes/${r.id}/edit`} className="border-2 border-ink bg-surface px-2 py-1 font-mono text-[9px] font-bold uppercase shadow-hard-sm">
                  edit
                </Link>
                <button
                  type="button"
                  aria-label={`delete ${r.titleEn}`}
                  disabled={busy === r.id}
                  onClick={() => void deleteItem("recipes", r.id)}
                  className="p-1 text-brand-deep hover:text-brand disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-6 font-mono text-[10px] leading-5 text-ink-soft">
        rule: editing an approved item re-submits it for review · قاعده: هر ویرایش، مورد را به حالت بررسی برمی‌گرداند
      </p>
    </div>
  );
}
