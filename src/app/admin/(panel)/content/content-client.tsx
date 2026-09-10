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
        published ? "bg-leaf text-ink" : "bg-mustard text-ink",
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
  const meta = KIND_META[kind];
  if (rows.length === 0) return <EmptyState label={meta.label.toLowerCase()} />;

  return (
    <div className="border-2 border-ink bg-surface shadow-hard">
      <Table>
        <TableHeader>
          <TableRow className="border-b-2 border-ink hover:bg-transparent">
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Title
            </TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Slug
            </TableHead>
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Vertical
            </TableHead>
            {meta.extraHead && (
              <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {meta.extraHead}
              </TableHead>
            )}
            <TableHead className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Status
            </TableHead>
            <TableHead className="text-right font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className="border-b border-line hover:bg-surface-dim/60">
              <TableCell className="max-w-[260px]">
                <TitleCell row={row} />
              </TableCell>
              <TableCell>
                <span dir="ltr" className="font-mono text-xs">
                  {row.slug}
                </span>
              </TableCell>
              <TableCell>
                <span dir="ltr" className="font-mono text-xs text-ink-soft">
                  {row.verticalId ?? "—"}
                </span>
              </TableCell>
              {kind === "recipes" && (
                <TableCell>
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
              <TableCell>
                <PublishBadge published={row.published} />
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="min-h-[36px] border-2 border-ink bg-brand px-3 font-mono text-[11px] font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
              Add Content
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="border-2 border-ink bg-surface font-mono text-[11px] uppercase tracking-wider shadow-hard">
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