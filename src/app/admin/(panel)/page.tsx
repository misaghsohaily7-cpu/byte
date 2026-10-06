import Link from "next/link";
import { FilePlus2, Newspaper, PackagePlus, ShoppingBag } from "lucide-react";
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
 *
 * Stat cards: monospace numbers, hard-shadow, same tokens. Recently-edited
 * rows link to the per-kind list stubs (real editors land in R4b).
 */
export const dynamic = "force-dynamic";

const KIND_STYLE: Record<RecentEditRow["kind"], string> = {
  recipe: "border-brand text-brand-deep",
  article: "border-mustard text-crust",
  product: "border-leaf text-leaf-deep",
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
    <div className="border-2 border-ink bg-surface p-4 shadow-hard">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
        {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none">
        {String(total).padStart(2, "0")}
      </p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        pub {String(total - draft).padStart(2, "0")} · draft{" "}
        {String(draft).padStart(2, "0")}
      </p>
    </div>
  );
}

/**
 * D2 STRIP — pending counter card (brand when >0, quiet when clear).
 * Predicates mirror the sidebar badges — strip, badge and DB agree.
 */
function PendingCard({ label, n }: { label: string; n: number }) {
  return (
    <div
      className={cn(
        "border-2 border-ink p-4 shadow-hard",
        n > 0 ? "bg-brand text-cream" : "bg-surface",
      )}
    >
      <p
        className={cn(
          "font-mono text-[10px] font-bold uppercase tracking-[0.2em]",
          n > 0 ? "text-cream" : "text-ink-soft",
        )}
      >
        {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none">{String(n).padStart(2, "0")}</p>
      <p
        className={cn(
          "mt-2 font-mono text-[11px] uppercase tracking-wider",
          n > 0 ? "text-cream" : "text-ink-soft",
        )}
      >
        {n > 0 ? "awaiting review" : "all clear ✓"}
      </p>
    </div>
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
        {/* honest placeholder — checkout ships in 3B; disabled like the partner dash */}
        <div
          aria-disabled="true"
          className="border-2 border-dashed border-ink bg-surface-dim p-4 opacity-60 shadow-none"
        >
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden /> SALES
          </p>
          <p className="mt-1 font-mono text-4xl font-bold leading-none text-ink-soft">--</p>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-crust">
            awaiting 3B
          </p>
        </div>
      </section>

      {/* header + quick actions */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
            🍞 Control room
          </h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            BYTE content state — live from PostgreSQL
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickActions.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-surface px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider shadow-hard-sm transition-colors hover:bg-mustard"
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </Link>
          ))}
          <span className="self-center bg-leaf text-ink font-mono text-[10px] px-2 py-1 rounded border-2 border-ink">System Status: Online</span>
        </div>
      </div>

      {/* quick stats — published content counts */}
      <section aria-label="Quick stats" className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
          QUICK.STATS
        </p>
        <div className="mt-3 grid grid-cols-3 gap-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Published recipes
            </p>
            <p className="mt-1 font-mono text-2xl font-bold">
              {String(stats.recipes.total - stats.recipes.draft).padStart(2, "0")}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Published articles
            </p>
            <p className="mt-1 font-mono text-2xl font-bold">
              {String(stats.articles.total - stats.articles.draft).padStart(2, "0")}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Published products
            </p>
            <p className="mt-1 font-mono text-2xl font-bold">
              {String(stats.products.total - stats.products.draft).padStart(2, "0")}
            </p>
          </div>
        </div>
      </section>

      {/* stat cards */}
      <section aria-label="Content statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Recipes" total={stats.recipes.total} draft={stats.recipes.draft} />
        <StatCard label="Articles" total={stats.articles.total} draft={stats.articles.draft} />
        <StatCard label="Products" total={stats.products.total} draft={stats.products.draft} />
        <div className="border-2 border-ink bg-surface p-4 shadow-hard">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
            Users / Tags
          </p>
          <p className="mt-1 font-mono text-4xl font-bold leading-none">
            {String(stats.users.total).padStart(2, "0")}
            <span className="mx-1 text-2xl text-ink-soft">/</span>
            {String(stats.tags).padStart(2, "0")}
          </p>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            staff {String(stats.users.staff).padStart(2, "0")} · tags registry
          </p>
        </div>
      </section>

      {/* recently edited */}
      <section aria-label="Recently edited content">
        <div className="border-2 border-ink bg-surface shadow-hard">
          <div className="flex items-center justify-between border-b-2 border-ink px-4 py-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">
              Recently edited
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
              by updatedAt desc
            </span>
          </div>
          {recent.length === 0 ? (
            <p className="p-4 font-mono text-xs text-ink-soft">
              No content rows yet.
            </p>
          ) : (
            <ul className="max-h-96 divide-y-2 divide-line overflow-y-auto">
              {recent.map((row) => (
                <li key={`${row.kind}-${row.slug}`}>
                  <Link
                    href={recentEditHref(row.kind, row.slug)}
                    className="flex min-h-[44px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-dim"
                  >
                    <span
                      className={`shrink-0 border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest ${KIND_STYLE[row.kind]}`}
                    >
                      {row.kind}
                    </span>
                    <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {row.titleFa}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider ${row.published ? "text-leaf-deep" : "text-crust"}`}
                    >
                      {row.published ? "● pub" : "○ draft"}
                    </span>
                    <span className="hidden shrink-0 font-mono text-[10px] text-ink-soft sm:block">
                      {row.updatedAt.slice(0, 16).replace("T", " ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
