"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import type { ContentOverview, ContentOverviewRow } from "@/lib/repositories/content";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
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

type Kind = "recipes" | "news" | "articles" | "products";
type EntityType = "recipe" | "article" | "product";

const KIND_META: Record<Kind, { labelFa: string; labelEn: string; entityType: EntityType; editPrefix: string; extraHeadFa: string; extraHeadEn: string }> = {
  recipes: { labelFa: "دستورپخت‌ها", labelEn: "Recipes", entityType: "recipe", editPrefix: "recipes", extraHeadFa: "نسخه‌ها", extraHeadEn: "Variations" },
  news: { labelFa: "اخبار", labelEn: "News", entityType: "article", editPrefix: "articles", extraHeadFa: "", extraHeadEn: "" },
  articles: { labelFa: "مقاله‌ها", labelEn: "Articles", entityType: "article", editPrefix: "articles", extraHeadFa: "", extraHeadEn: "" },
  products: { labelFa: "محصولات", labelEn: "Products", entityType: "product", editPrefix: "products", extraHeadFa: "موجودی", extraHeadEn: "Stock" },
};

function PublishBadge({ published }: { published: boolean }) {
  const { text } = useAdminLang();
  return (
    <Badge variant={published ? "solidLeaf" : "mustard"} size="xs">
      {published ? text("منتشرشده", "Published") : text("پیش‌نویس", "Draft")}
    </Badge>
  );
}

function TitleCell({ row }: { row: ContentOverviewRow }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold" dir="rtl">
        {row.titleFa || "—"}
      </p>
      <p dir="ltr" className="truncate font-mono text-[10px] text-ink-soft">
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
  const { dir, isFa, text, num } = useAdminLang();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const meta = KIND_META[kind];
  const label = isFa ? meta.labelFa : meta.labelEn;
  const extraHead = isFa ? meta.extraHeadFa : meta.extraHeadEn;
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  if (rows.length === 0) return <AdminEmptyState message={text("موردی وجود ندارد.", `No ${meta.labelEn.toLowerCase()} yet.`)} />;

  return (
    <div className="space-y-3" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="space-y-2 md:hidden" aria-label={`${label}`}>
        {sliceAdminPage(rows, safePage, pageSize).map((row) => (
          <Surface asChild key={row.id} variant="raised-sm" className="min-w-0 space-y-3 p-3">
            <li>
              <div className="min-w-0">
                <TitleCell row={row} />
                <p dir="ltr" className="mt-1 break-all font-mono text-[10px] text-ink-soft">/{row.slug}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs">
                <div>
                  <dt className="text-[10px] text-ink-soft">{text("دنیا", "Vertical")}</dt>
                  <dd dir="ltr" className="break-all font-mono">{row.verticalId ?? "—"}</dd>
                </div>
                {kind === "recipes" && (
                  <div>
                    <dt className="text-[10px] text-ink-soft">{text("نسخه‌ها", "Variations")}</dt>
                    <dd className="font-mono font-bold tabular-nums">{num(row.variationCount ?? 0)}</dd>
                  </div>
                )}
                {kind === "products" && (
                  <div>
                    <dt className="text-[10px] text-ink-soft">{text("موجودی", "Stock")}</dt>
                    <dd><Badge variant={row.inStock ? "success" : "brand"} size="xs">{row.inStock ? text("موجود", "In stock") : text("ناموجود", "Out")}</Badge></dd>
                  </div>
                )}
                <div>
                  <dt className="text-[10px] text-ink-soft">{text("وضعیت", "Status")}</dt>
                  <dd className="mt-0.5"><PublishBadge published={row.published} /></dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/${meta.editPrefix}/${row.slug}/edit`}>
                    <Pencil aria-hidden /> {text("ویرایش", "Edit")}
                  </Link>
                </Button>
                <label className="flex min-h-9 cursor-pointer items-center gap-2 font-body text-xs font-bold">
                  <span>{row.published ? text("منتشرشده", "Published") : text("پیش‌نویس", "Draft")}</span>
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
          {extraHead && <col className="w-[10%]" />}
          <col className="w-[11%]" />
          <col className="w-[13%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{text("عنوان", "Title")}</TableHead>
            <TableHead>{text("اسلاگ", "Slug")}</TableHead>
            <TableHead>{text("دنیا", "Vertical")}</TableHead>
            {extraHead && <TableHead>{extraHead}</TableHead>}
            <TableHead>{text("وضعیت", "Status")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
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
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {num(row.variationCount ?? 0)}
                  </span>
                </TableCell>
              )}
              {kind === "products" && (
                <TableCell>
                  <Badge variant={row.inStock ? "success" : "brand"} size="xs">
                    {row.inStock ? text("موجود", "In stock") : text("ناموجود", "Out")}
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
                      href={`/admin/${meta.editPrefix}/${row.slug}/edit`}
                      aria-label={`${text("ویرایش", "Edit")}: ${row.slug}`}
                      title={`${text("ویرایش", "Edit")}: ${row.slug}`}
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
  const { dir, isFa, text, num } = useAdminLang();
  const [data, setData] = useState<ContentOverview>(initial);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function onToggle(row: ContentOverviewRow) {
    const kind = (Object.keys(KIND_META) as Kind[]).find((k) =>
      data[k].some((r) => r.id === row.id),
    );
    if (!kind || busyId) return;
    const entityType = KIND_META[kind].entityType;
    const nextPublished = !row.published;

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
      setData((prev) => ({
        ...prev,
        [kind]: prev[kind].map((r) =>
          r.id === row.id ? { ...r, published: Boolean(payload.published) } : r,
        ),
      }));
      toast({
        title: nextPublished ? text("منتشر شد", "Published") : text("از انتشار خارج شد", "Unpublished"),
        description: text(
          `${row.slug} اکنون ${nextPublished ? "فعال" : "مخفی"} است.`,
          `${row.slug} is now ${nextPublished ? "live" : "hidden"} — public pages revalidated.`,
        ),
      });
    } catch (err) {
      setData((prev) => ({
        ...prev,
        [kind]: prev[kind].map((r) =>
          r.id === row.id ? { ...r, published: !nextPublished } : r,
        ),
      }));
      toast({
        title: text("تغییر وضعیت ناموفق بود", "Toggle failed"),
        description:
          err instanceof Error && err.message === "forbidden"
            ? text("دسترسی تغییر وضعیت انتشار ندارید.", "Your role cannot change publish state.")
            : text("تغییر برگشت داده شد — دوباره تلاش کنید.", "The change was reverted — try again."),
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4" dir={dir}>
      <div className="flex justify-end">
        <DropdownMenu dir={dir}>
          <DropdownMenuTrigger asChild>
            <Button size="sm">
              <Plus aria-hidden />
              {text("افزودن محتوا", "Add Content")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="font-body text-start text-xs">
            <DropdownMenuItem asChild>
              <Link href="/admin/articles/new?type=news">{text("خبر جدید", "News")}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/articles/new">{text("مقاله جدید", "Article")}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/recipes/new">{text("دستور جدید", "Recipe")}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/products/new">{text("محصول جدید", "Product")}</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Tabs defaultValue="recipes" className="w-full" data-number-locale={isFa ? undefined : "latin"}>
        <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
          {(Object.keys(KIND_META) as Kind[]).map((k) => (
            <TabsTrigger key={k} value={k} className="min-h-9 flex-initial px-4">
              {isFa ? KIND_META[k].labelFa : KIND_META[k].labelEn} ({num(data[k].length)})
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
