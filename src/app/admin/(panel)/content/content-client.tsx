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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { AdminEmptyState } from "@/components/admin/admin-ui";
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
    <Badge variant={published ? "solidLeaf" : "mustard"} size="xs">
      {published ? "Published" : "Draft"}
    </Badge>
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
  if (rows.length === 0) return <AdminEmptyState message={`no ${meta.label.toLowerCase()} yet`} />;

  return (
    <div className="space-y-3" data-number-locale="latin">
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="space-y-2 md:hidden" aria-label={`${meta.label} content`}>
        {sliceAdminPage(rows, safePage, pageSize).map((row) => (
          <Surface asChild key={row.id} variant="raised-sm" className="min-w-0 space-y-3 p-3">
            <li>
              <div className="min-w-0">
                <TitleCell row={row} />
                <p dir="ltr" className="mt-1 break-all font-mono text-[10px] text-ink-soft">/{row.slug}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs">
                <div>
                  <dt className="text-[10px] text-ink-soft">Vertical</dt>
                  <dd dir="ltr" className="break-all font-mono">{row.verticalId ?? "—"}</dd>
                </div>
                {kind === "recipes" && (
                  <div>
                    <dt className="text-[10px] text-ink-soft">Variations</dt>
                    <dd className="font-mono font-bold tabular-nums">{String(row.variationCount ?? 0).padStart(2, "0")}</dd>
                  </div>
                )}
                {kind === "products" && (
                  <div>
                    <dt className="text-[10px] text-ink-soft">Stock</dt>
                    <dd><Badge variant={row.inStock ? "success" : "brand"} size="xs">{row.inStock ? "In stock" : "Out"}</Badge></dd>
                  </div>
                )}
                <div>
                  <dt className="text-[10px] text-ink-soft">Status</dt>
                  <dd className="mt-0.5"><PublishBadge published={row.published} /></dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/${kind}/${row.slug}/edit`}>
                    <Pencil aria-hidden /> Edit
                  </Link>
                </Button>
                <label className="flex min-h-9 cursor-pointer items-center gap-2 font-mono text-[10px] font-bold uppercase">
                  <span>{row.published ? "Published" : "Draft"}</span>
                  <Switch checked={row.published} disabled={busyId === row.id} aria-label={`Toggle publish for ${row.slug}`} onCheckedChange={() => onToggle(row)} />
                  {busyId === row.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}
                </label>
              </div>
            </li>
          </Surface>
        ))}
      </ul>
      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed">
        <colgroup>
          <col className="w-[30%]" />
          <col className="w-[21%]" />
          <col className="w-[15%]" />
          {meta.extraHead && <col className="w-[10%]" />}
          <col className="w-[11%]" />
          <col className="w-[13%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Title</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead>Vertical</TableHead>
            {meta.extraHead && <TableHead>{meta.extraHead}</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead className="text-end">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sliceAdminPage(rows, safePage, pageSize).map((row) => (
            <TableRow key={row.id}>
              <TableCell className="max-w-[260px] whitespace-normal">
                <TitleCell row={row} />
              </TableCell>
              <TableCell className="whitespace-normal">
                <span dir="ltr" className="break-all font-mono text-xs text-ink-soft">
                  /{row.slug}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <Badge variant="outline" size="xs">{row.verticalId ?? "—"}</Badge>
              </TableCell>
              {kind === "recipes" && (
                <TableCell>
                  <span dir="ltr" className="font-mono text-xs font-bold tabular-nums">
                    {String(row.variationCount ?? 0).padStart(2, "0")}
                  </span>
                </TableCell>
              )}
              {kind === "products" && (
                <TableCell>
                  <Badge variant={row.inStock ? "success" : "brand"} size="xs">
                    {row.inStock ? "In stock" : "Out"}
                  </Badge>
                </TableCell>
              )}
              <TableCell>
                <PublishBadge published={row.published} />
              </TableCell>
              <TableCell className="text-end">
                <div className="flex items-center justify-end gap-2">
                  <Button asChild variant="outline" size="icon-sm">
                    <Link
                      href={`/admin/${kind}/${row.slug}/edit`}
                      aria-label={`Edit ${meta.label.slice(0, -1)}: ${row.slug}`}
                      title={`Edit ${meta.label.slice(0, -1)}: ${row.slug}`}
                    >
                      <Pencil aria-hidden />
                    </Link>
                  </Button>
                  <Switch
                    size="sm"
                    checked={row.published}
                    disabled={busyId === row.id}
                    aria-label={`Toggle publish for ${row.slug}`}
                    onCheckedChange={() => onToggle(row)}
                  />
                  {busyId === row.id && (
                    <Loader2 className="inline h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
            <Button size="sm">
              <Plus aria-hidden />
              Add Content
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="font-mono text-start text-[11px] uppercase tracking-wider">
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

      <Tabs defaultValue="recipes" className="w-full" data-number-locale="latin">
      <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
        {(Object.keys(KIND_META) as Kind[]).map((k) => (
          <TabsTrigger key={k} value={k} className="min-h-9 flex-initial px-4">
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
