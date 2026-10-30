"use client";

/**
 * /admin/content client (B1 + Edit Links) — utilitarian, dir=ltr, English.
 * Three tabs (RECIPES | ARTICLES | PRODUCTS, counts in labels), one row
 * per item: title (FA primary / EN secondary), slug, vertical, kind-specific
 * column, publish badge, Edit button, and one-click Switch toggle.
 */
import Link from "next/link";
import { useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import type { ContentOverview, ContentOverviewRow } from "@/lib/repositories/content";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type Kind = "recipes" | "articles" | "products";
type EntityType = "recipe" | "article" | "product";

const KIND_META: Record<Kind, { label: string; entityType: EntityType; extraHead: string }> = {
  recipes: { label: "Recipes", entityType: "recipe", extraHead: "Variations" },
  articles: { label: "Articles", entityType: "article", extraHead: "" },
  products: { label: "Products", entityType: "product", extraHead: "Stock" },
};

function PublishBadge({ published }: { published: boolean }) {
  return (
    <span
      className={cn(
        "inline-block border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
        published ? "bg-leaf-deep text-surface" : "bg-mustard text-ink-on-accent",
      )}
    >
      {published ? "Published" : "Draft"}
    </span>
  );
}

function TitleCell({ row }: { row: ContentOverviewRow }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold" dir="rtl">
        {row.titleFa || "—"}
      </p>
      <p className="truncate font-mono text-[10px] uppercase tracking-wider text-ink-soft">
        {row.titleEn || "—"}
      </p>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="border-2 border-dashed border-line p-10 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-ink-soft">
        no {label} yet
      </p>
    </div>
  );
}

function ContentTable({
  kind,
  rows,
  busyId,
  onToggle,
}: {
  kind: Kind;
  rows: ContentOverviewRow[];
  busyId: string | null;
  onToggle: (row: ContentOverviewRow) => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const meta = KIND_META[kind];
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  if (rows.length === 0) return <EmptyState label={meta.label.toLowerCase()} />;

  return (
    <div className="space-y-3">
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="hidden" aria-label={`${meta.label} content`}>
        {sliceAdminPage(rows, safePage, pageSize).map((row) => (
          <li key={row.id} className="surface-raised-sm min-w-0 space-y-3 p-3">
            <div className="min-w-0"><TitleCell row={row} /><p dir="ltr" className="mt-1 break-all font-mono text-[10px] text-ink-soft">/{row.slug}</p></div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs">
              <div><dt className="text-[10px] text-ink-soft">Vertical</dt><dd dir="ltr" className="break-all font-mono">{row.verticalId ?? "—"}</dd></div>
              {kind === "recipes" && <div><dt className="text-[10px] text-ink-soft">Variations</dt><dd className="font-mono font-bold">{String(row.variationCount ?? 0).padStart(2, "0")}</dd></div>}
              {kind === "products" && <div><dt className="text-[10px] text-ink-soft">Stock</dt><dd className={cn("font-mono text-[10px] font-bold uppercase", row.inStock ? "text-leaf-deep" : "text-crust")}>{row.inStock ? "In stock" : "Out"}</dd></div>}
              <div><dt className="text-[10px] text-ink-soft">Status</dt><dd><PublishBadge published={row.published} /></dd></div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link href={`/admin/${kind}/${row.slug}/edit`} className="inline-flex min-h-9 items-center gap-2 border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase"><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit</Link>
              <label className="flex min-h-9 items-center gap-2 font-mono text-[10px] font-bold uppercase"><span>{row.published ? "Published" : "Draft"}</span><Switch checked={row.published} disabled={busyId === row.id} aria-label={`Toggle publish for ${row.slug}`} onCheckedChange={() => onToggle(row)} className="data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input" />{busyId === row.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}</label>
            </div>
          </li>
        ))}
      </ul>
      <div className="min-w-0 surface-raised">
      <Table className="table-fixed">
        <colgroup>
          <col className="w-[56%] sm:w-[28%]" />
          <col className="hidden sm:table-column sm:w-[22%]" />
          <col className="hidden sm:table-column sm:w-[18%]" />
          {meta.extraHead && <col className="hidden sm:table-column sm:w-[8%]" />}
          <col className="w-[20%] sm:w-[12%]" />
          <col className="w-[24%] sm:w-[16%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="border-b-2 border-ink hover:bg-transparent">
            <TableHead className="px-1 font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft sm:px-2 sm:text-[10px]">
              Title
            </TableHead>
            <TableHead className="hidden font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft sm:table-cell">
              Slug
            </TableHead>
            <TableHead className="hidden font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft sm:table-cell">
              Vertical
            </TableHead>
            {meta.extraHead && (
              <TableHead className="hidden font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft sm:table-cell">
                {meta.extraHead}
              </TableHead>
            )}
            <TableHead className="px-1 font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft sm:px-2 sm:text-[10px]">
              Status
            </TableHead>
            <TableHead className="px-1 text-right font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft sm:px-2 sm:text-[10px]">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sliceAdminPage(rows, safePage, pageSize).map((row) => (
            <TableRow key={row.id} className="border-b border-line hover:bg-surface-dim/60">
              <TableCell className="w-[56%] max-w-[260px] whitespace-normal px-1 sm:w-[28%] sm:px-2">
                <TitleCell row={row} />
              </TableCell>
              <TableCell className="hidden w-[22%] whitespace-normal sm:table-cell">
                <span dir="ltr" className="break-all font-mono text-xs">
                  {row.slug}
                </span>
              </TableCell>
              <TableCell className="hidden w-[18%] whitespace-normal sm:table-cell">
                <span dir="ltr" className="break-all font-mono text-xs text-ink-soft">
                  {row.verticalId ?? "—"}
                </span>
              </TableCell>
              {kind === "recipes" && (
                <TableCell className="hidden sm:table-cell">
                  <span dir="ltr" className="font-mono text-xs font-bold">
                    {String(row.variationCount ?? 0).padStart(2, "0")}
                  </span>
                </TableCell>
              )}
              {kind === "products" && (
                <TableCell>
                  <span
                    className={cn(
                      "font-mono text-[10px] font-bold uppercase tracking-widest",
                      row.inStock ? "text-leaf-deep" : "text-crust",
                    )}
                  >
                    {row.inStock ? "In stock" : "Out"}
                  </span>
                </TableCell>
              )}
              <TableCell className="px-1 sm:px-2">
                <span className="font-mono text-[8px] font-bold uppercase sm:hidden">{row.published ? "Published" : "Draft"}</span>
                <span className="hidden sm:inline"><PublishBadge published={row.published} /></span>
              </TableCell>
              <TableCell className="w-[24%] whitespace-normal px-1 text-right sm:w-[16%] sm:px-2">
                <div className="flex flex-wrap items-center justify-start gap-1 sm:justify-end sm:gap-2">
                  {/* Edit Button */}
                  <Link
                    href={`/admin/${kind}/${row.slug}/edit`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-ink/30 text-ink hover:bg-ink/5 transition-colors"
                    title={`Edit ${meta.label.slice(0, -1)}: ${row.slug}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>

                  {/* Publish Switch */}
                  <Switch
                    checked={row.published}
                    disabled={busyId === row.id}
                    aria-label={`Toggle publish for ${row.slug}`}
                    onCheckedChange={() => onToggle(row)}
                    className="data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input"
                  />
                  
                  {/* Loading Spinner */}
                  {busyId === row.id && (
                    <Loader2 className="inline h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      </div>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}

export function ContentClient({ initial }: { initial: ContentOverview }) {
  const { toast } = useToast();
  const [data, setData] = useState<ContentOverview>(initial);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function onToggle(row: ContentOverviewRow) {
    const kind = (Object.keys(KIND_META) as Kind[]).find((k) =>
      data[k].some((r) => r.id === row.id),
    );
    if (!kind || busyId) return;
    const entityType = KIND_META[kind].entityType;
    const nextPublished = !row.published;

    // optimistic flip
    setData((prev) => ({
      ...prev,
      [kind]: prev[kind].map((r) =>
        r.id === row.id ? { ...r, published: nextPublished } : r,
      ),
    }));
    setBusyId(row.id);

    try {
      const res = await fetch("/api/admin/content/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, id: row.id, published: nextPublished }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        id?: string;
        published?: boolean;
        error?: string;
      };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      // reconcile with server truth
      setData((prev) => ({
        ...prev,
        [kind]: prev[kind].map((r) =>
          r.id === row.id ? { ...r, published: Boolean(payload.published) } : r,
        ),
      }));
      toast({
        title: nextPublished ? "Published" : "Unpublished",
        description: `${row.slug} is now ${nextPublished ? "live" : "hidden"} — public pages revalidated.`,
      });
    } catch (err) {
      // revert on failure
      setData((prev) => ({
        ...prev,
        [kind]: prev[kind].map((r) =>
          r.id === row.id ? { ...r, published: !nextPublished } : r,
        ),
      }));
      toast({
        title: "Toggle failed",
        description:
          err instanceof Error && err.message === "forbidden"
            ? "Your role cannot change publish state."
            : "The change was reverted — try again.",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* unified "+ Add Content" entry point — one button for all kinds */}
      <div className="flex justify-end">
        <DropdownMenu dir="ltr">
          <DropdownMenuTrigger asChild>
            <Button className="min-h-[36px] border-2 border-ink bg-brand-deep px-3 font-mono text-[11px] font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
              Add Content
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="surface-raised font-mono text-start text-[11px] uppercase tracking-wider">
            <DropdownMenuItem asChild>
              <Link href="/admin/articles/new">Article</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/recipes/new">Recipe</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/products/new">Product</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Tabs defaultValue="recipes" className="w-full">
      <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-2 border-ink bg-surface p-1">
        {(Object.keys(KIND_META) as Kind[]).map((k) => (
          <TabsTrigger
            key={k}
            value={k}
            className="rounded-none border-2 border-transparent font-mono text-[11px] font-bold uppercase tracking-widest data-[state=active]:border-ink data-[state=active]:bg-cream"
          >
            {KIND_META[k].label} ({data[k].length})
          </TabsTrigger>
        ))}
      </TabsList>
      {(Object.keys(KIND_META) as Kind[]).map((k) => (
        <TabsContent key={k} value={k} className="mt-4">
          <ContentTable
            kind={k}
            rows={data[k]}
            busyId={busyId}
            onToggle={onToggle}
          />
        </TabsContent>
      ))}
      </Tabs>
    </div>
  );
}
