import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2, Newspaper, PackagePlus, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { AdminEmptyState, AdminPageHeader } from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";
import {
  getDashboardStats,
  getRecentlyEdited,
  type RecentEditRow,
} from "@/lib/repositories/admin-stats";
import { recentEditHref } from "@/lib/admin/recent-links";

/**
 * /admin — DASHBOARD (R4a).
 *
 * PERFORMANCE: layout gate = 1 query (live role) + this page = exactly 2
 * more (ONE subselect stats round-trip + ONE recent-edits UNION round-trip).
 * Render time + query count are logged to dev.log for VERIFY.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BYTE Admin", robots: { index: false, follow: false } };

const KIND_VARIANT: Record<RecentEditRow["kind"], "brand" | "mustard" | "success"> = {
  recipe: "brand",
  article: "mustard",
  product: "success",
};

function StatCard({
  label,
  total,
  draft,
}: {
  label: string;
  total: number;
  draft: number;
}) {
  return (
    <Surface variant="raised" className="p-4" data-number-locale="latin">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
        {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none tabular-nums">
        {String(total).padStart(2, "0")}
      </p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider tabular-nums text-ink-soft">
        pub {String(total - draft).padStart(2, "0")} · draft{" "}
        {String(draft).padStart(2, "0")}
      </p>
    </Surface>
  );
}

/**
 * D2 STRIP — pending counter card (solidBrand when >0, quiet when clear).
 */
function PendingCard({ label, n }: { label: string; n: number }) {
  return (
    <Surface
      variant="raised"
      data-number-locale="latin"
      className={cn(
        "p-4",
        n > 0 && "bg-brand-deep text-surface",
      )}
    >
      <p
        className={cn(
          "font-mono text-[10px] font-bold uppercase tracking-[0.2em]",
          n > 0 ? "text-surface/90" : "text-ink-soft",
        )}
      >
        {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none tabular-nums">
        {String(n).padStart(2, "0")}
      </p>
      <p
        className={cn(
          "mt-2 font-mono text-[11px] uppercase tracking-wider",
          n > 0 ? "text-surface/90" : "text-ink-soft",
        )}
      >
        {n > 0 ? "awaiting review" : "all clear ✓"}
      </p>
    </Surface>
  );
}

export default async function AdminDashboardPage() {
  const t0 = Date.now();
  const [stats, recent] = await Promise.all([
    getDashboardStats(),
    getRecentlyEdited(8),
  ]);
  console.log(
    `[admin] dashboard render ${Date.now() - t0}ms · 2 DB queries (+1 layout gate)`,
  );

  const quickActions = [
    { href: "/admin/recipes/new", label: "New recipe", Icon: FilePlus2 },
    { href: "/admin/articles/new", label: "New article", Icon: Newspaper },
    { href: "/admin/products/new", label: "New product", Icon: PackagePlus },
  ];

  return (
    <div className="space-y-6" dir="ltr">
      {/* ── D2 STAT STRIP — server-rendered, one aggregate round-trip ── */}
      <section aria-label="Content state strip" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="RECIPES" total={stats.recipes.total} draft={stats.recipes.draft} />
        <StatCard label="ARTICLES" total={stats.articles.total} draft={stats.articles.draft} />
        <StatCard label="PRODUCTS" total={stats.products.total} draft={stats.products.draft} />
        <PendingCard label="PENDING APPROVALS" n={stats.pending.approvals} />
        <PendingCard label="PENDING COMMENTS" n={stats.pending.comments} />
        <PendingCard label="PENDING PARTNERS" n={stats.pending.partners} />
        <Surface
          variant="dashed"
          aria-disabled="true"
          className="bg-surface-dim p-4 opacity-70"
          data-number-locale="latin"
        >
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden /> SALES
          </p>
          <p className="mt-1 font-mono text-4xl font-bold leading-none text-ink-soft">--</p>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-crust">
            awaiting 3B
          </p>
        </Surface>
        {/* D3 — the USERS/TAGS card lives HERE */}
        <Surface variant="raised" className="p-4" data-number-locale="latin">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            USERS / TAGS
          </p>
          <p className="mt-1 font-mono text-4xl font-bold leading-none tabular-nums">
            {String(stats.users.total).padStart(2, "0")}
            <span className="mx-1 text-2xl text-ink-soft">/</span>
            {String(stats.tags).padStart(2, "0")}
          </p>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider tabular-nums text-ink-soft">
            staff {String(stats.users.staff).padStart(2, "0")} · tags registry
          </p>
        </Surface>
      </section>

      {/* header + quick actions */}
      <AdminPageHeader
        title="Control room"
        subtitle="BYTE content state — live from PostgreSQL"
        actions={
          <>
            {quickActions.map(({ href, label, Icon }) => (
              <Button key={href} asChild variant="neutral" size="sm">
                <Link href={href}>
                  <Icon aria-hidden />
                  {label}
                </Link>
              </Button>
            ))}
            <Badge variant="success" size="default" className="min-h-[38px]">
              <span aria-hidden className="size-2 rounded-full bg-leaf-deep" />
              System status: online
            </Badge>
          </>
        }
      />

      {/* quick stats — published content counts */}
      <Surface variant="raised" asChild className="p-4" data-number-locale="latin">
        <section aria-label="Quick stats">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            QUICK.STATS
          </p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                Published recipes
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {String(stats.recipes.total - stats.recipes.draft).padStart(2, "0")}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                Published articles
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {String(stats.articles.total - stats.articles.draft).padStart(2, "0")}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                Published products
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {String(stats.products.total - stats.products.draft).padStart(2, "0")}
              </p>
            </div>
          </div>
        </section>
      </Surface>

      {/* recently edited */}
      <section aria-label="Recently edited content">
        <Surface variant="raised" className="overflow-hidden">
          <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink">
              Recently edited
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
              by updatedAt desc
            </span>
          </div>
          {recent.length === 0 ? (
            <div className="p-4">
              <AdminEmptyState message="No content rows yet." />
            </div>
          ) : (
            <ul className="divide-y-2 divide-line">
              {recent.map((row) => (
                <li key={`${row.kind}-${row.slug}`}>
                  <Link
                    href={recentEditHref(row.kind, row.slug)}
                    className="flex min-h-[44px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-dim"
                  >
                    <Badge variant={KIND_VARIANT[row.kind]} size="xs">
                      {row.kind}
                    </Badge>
                    <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                      {row.titleFa}
                    </span>
                    <Badge
                      variant={row.published ? "success" : "mustard"}
                      size="xs"
                      data-number-locale="latin"
                    >
                      {row.published ? "● pub" : "○ draft"}
                    </Badge>
                    <span
                      data-number-locale="latin"
                      className="hidden shrink-0 font-mono text-[10px] tabular-nums text-ink-soft sm:block"
                    >
                      {row.updatedAt.slice(0, 16).replace("T", " ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </section>
    </div>
  );
}
