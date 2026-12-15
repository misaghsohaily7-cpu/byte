"use client";

/**
 * PHASE 3A-UX — shared owner list for /partner/products and /partner/recipes.
 * Rows: name, moderation-status badge, created date, edit, delete (with
 * confirm). Empty state pushes the submit CTA. The API is the owner gate —
 * this client only renders what GET /api/partner/{kind} returns.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type OwnItem = {
  id: string;
  slug: string;
  approvalStatus: string;
  createdAt: string;
  nameFa?: string;
  nameEn?: string;
  titleFa?: string;
  titleEn?: string;
};

const COPY = {
  products: {
    emptyFa: "هنوز محصولی ثبت نکرده‌اید",
    emptyEn: "No products yet",
    ctaFa: "ثبت محصول جدید",
    ctaEn: "Submit New Product",
    newHref: "/partner/products/new",
    deletedFa: "محصول حذف شد",
  },
  recipes: {
    emptyFa: "هنوز دستوری ثبت نکرده‌اید",
    emptyEn: "No recipes yet",
    ctaFa: "ثبت دستور جدید",
    ctaEn: "Submit New Recipe",
    newHref: "/partner/recipes/new",
    deletedFa: "دستور حذف شد",
  },
} as const;

export function PartnerListClient({ kind }: { kind: "products" | "recipes" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<OwnItem[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const copy = COPY[kind];

  const fetchItems = useCallback(async () => {
    const res = await fetch(`/api/partner/${kind}`, { cache: "no-store" });
    const data = (await res.json()) as Partial<Record<string, OwnItem[]>>;
    return res.ok ? data[kind] ?? [] : [];
  }, [kind]);

  const load = useCallback(async () => {
    try {
      setItems(await fetchItems());
    } catch {
      setItems([]);
    }
  }, [fetchItems]);

  useEffect(() => {
    let alive = true;
    void fetchItems().then((rows) => {
      if (alive) setItems(rows);
    }).catch(() => {
      if (alive) setItems([]);
    });
    return () => { alive = false; };
  }, [fetchItems]);

  async function remove(id: string, nameEn: string) {
    if (!window.confirm(`Delete «${nameEn}»? این مورد حذف می‌شود.`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/partner/${kind}/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: copy.deletedFa, description: "Deleted." });
        await load();
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusyId(null);
    }
  }

  if (items === null) {
    return (
      <p className="mt-6 font-mono text-xs text-ink-soft">
        <LoaderCircle className="inline h-3.5 w-3.5 animate-spin" aria-hidden /> loading…
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-6 border-2 border-dashed border-line bg-surface p-8 text-center" dir="rtl">
        <p className="font-display text-lg font-bold">{copy.emptyFa}</p>
        <p className="mt-1 font-mono text-xs uppercase tracking-widest text-ink-soft">{copy.emptyEn}</p>
        <Link
          href={copy.newHref}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 border-2 border-border bg-brand px-4 font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {copy.ctaFa} · {copy.ctaEn}
        </Link>
      </div>
    );
  }

  return (
    <ul className="mt-6 space-y-2">
      {items.map((item) => {
        const nameFa = item.nameFa ?? item.titleFa ?? "—";
        const nameEn = item.nameEn ?? item.titleEn ?? item.slug;
        return (
          <li
            key={item.id}
            className="flex min-h-[52px] flex-wrap items-center gap-2 surface-raised-sm px-3 py-2"
          >
            <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">{nameFa}</span>
            <span dir="ltr" className="hidden font-mono text-[10px] text-ink-soft sm:block">{nameEn}</span>
            <StatusBadge status={item.approvalStatus} />
            <span className="font-mono text-[10px] text-ink-soft">{item.createdAt?.slice(0, 10) ?? ""}</span>
            <Link
              href={`${copy.newHref.replace(/\/new$/, "")}/${item.id}/edit`}
              className="flex min-h-[34px] items-center gap-1 border-2 border-border bg-cream px-2 py-1 font-mono text-[9px] font-bold uppercase shadow-hard-sm hover:bg-surface"
            >
              <Pencil className="h-3 w-3" aria-hidden /> edit
            </Link>
            <button
              type="button"
              aria-label={`delete ${nameEn}`}
              disabled={busyId === item.id}
              onClick={() => void remove(item.id, nameEn)}
              className="flex min-h-[34px] items-center border-2 border-border bg-cream px-2 py-1 text-brand-deep shadow-hard-sm hover:text-brand disabled:opacity-40"
            >
              {busyId === item.id ? (
                <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-3 w-3" aria-hidden />
              )}
            </button>
          </li>
        );
      })}
      <li className="pt-1">
        <Link
          href={copy.newHref}
          className="inline-flex min-h-[42px] items-center gap-2 border-2 border-border bg-brand px-4 font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {copy.ctaFa} · {copy.ctaEn}
        </Link>
      </li>
    </ul>
  );
}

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
