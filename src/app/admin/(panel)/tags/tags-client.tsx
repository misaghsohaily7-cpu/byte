"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, RefreshCw, Search, Tags, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TAG_GROUPS, tagGroupLabel } from "@/lib/tag-groups";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminFilterBar,
  AdminPageHeader,
} from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type TagRow = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  group: string | null;
  usage: { recipes: number; articles: number; products: number; total: number };
};

type TagDraft = { id: string; nameFa: string; nameEn: string; group: string };
type GroupFilter = "all" | "unassigned" | string;

const UNASSIGNED_SENTINEL = "__unassigned__";

function TagGroupSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <Select
      value={value || UNASSIGNED_SENTINEL}
      onValueChange={(next) => onChange(next === UNASSIGNED_SENTINEL ? "" : next)}
    >
      <SelectTrigger aria-label={label} size="sm" className="w-full font-mono text-[11px] font-bold">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="font-mono text-xs">
        <SelectItem value={UNASSIGNED_SENTINEL}>بدون گروه · Unassigned</SelectItem>
        {TAG_GROUPS.map((group) => (
          <SelectItem key={group.value} value={group.value}>
            {group.nameFa} · {group.nameEn}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Admin registry for bilingual tags, their semantic group, and usage. */
export function TagsClient() {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [tags, setTags] = useState<TagRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState<TagDraft | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [newTag, setNewTag] = useState({ nameFa: "", nameEn: "", group: "" });
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TagRow | null>(null);

  const fetchTags = useCallback(async () => {
    const res = await fetch("/api/admin/tags", { cache: "no-store" });
    if (!res.ok) throw new Error("Tag registry could not be loaded");
    const data = (await res.json()) as { tags?: TagRow[] };
    return data.tags ?? [];
  }, []);

  const load = useCallback(async () => {
    try {
      setTags(await fetchTags());
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [fetchTags]);

  useEffect(() => {
    let alive = true;
    void fetchTags().then((rows) => {
      if (alive) {
        setTags(rows);
        setLoadError(false);
      }
    }).catch(() => {
      if (alive) setLoadError(true);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [fetchTags]);

  const filteredTags = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return tags.filter((tag) => {
      const matchesGroup =
        groupFilter === "all" ||
        (groupFilter === "unassigned" ? !tag.group : tag.group === groupFilter);
      const matchesQuery =
        !normalizedQuery ||
        [tag.slug, tag.nameFa, tag.nameEn].some((value) =>
          value.toLocaleLowerCase().includes(normalizedQuery),
        );
      return matchesGroup && matchesQuery;
    });
  }, [groupFilter, query, tags]);
  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredTags.length / pageSize)));
  const visibleTags = useMemo(() => sliceAdminPage(filteredTags, safePage, pageSize), [filteredTags, safePage, pageSize]);

  async function create(event: FormEvent<HTMLFormElement> | FormEvent) {
    event.preventDefault();
    if (!newTag.nameFa.trim()) return;
    setBusy("create");
    try {
      const res = await fetch("/api/admin/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: newTag.nameFa.trim(),
          nameEn: newTag.nameEn.trim() || undefined,
          group: newTag.group || null,
        }),
      });
      if (res.status === 201) {
        toast({ title: "Tag created" });
        setCreateOpen(false);
        setNewTag({ nameFa: "", nameEn: "", group: "" });
        await load();
      } else {
        toast({ title: "Create failed — check the slug and names", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function syncStandardTags() {
    setSyncOpen(false);
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/tags/sync", { method: "POST" });
      const data = (await res.json()) as { created?: number; total?: number };
      if (!res.ok) throw new Error("sync_failed");
      toast({ title: `${data.created ?? 0} tags added · ${data.total ?? 0} standard tags checked` });
      await load();
    } catch {
      toast({ title: "Could not sync the standard tag set", variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy("edit");
    try {
      const res = await fetch(`/api/admin/tags/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: editing.nameFa.trim(),
          nameEn: editing.nameEn.trim(),
          group: editing.group || null,
        }),
      });
      if (res.ok) {
        toast({ title: "Tag updated" });
        setEditing(null);
        await load();
      } else {
        toast({ title: "Update failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function doDelete(force: boolean) {
    if (!pendingDelete) return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/admin/tags/${pendingDelete.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = (await res.json()) as { error?: string; usage?: TagRow["usage"] };
      if (res.ok) {
        toast({ title: `Tag deleted (${pendingDelete.slug})` });
        setPendingDelete(null);
        await load();
      } else if (data.error === "in_use" && data.usage) {
        setPendingDelete({ ...pendingDelete, usage: data.usage });
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  const groupCount = (group: string | null) =>
    tags.filter((tag) => tag.group === group).length;

  return (
    <div className="space-y-4" dir={dir}>
      <AdminPageHeader
        title={text("برچسب‌ها (تگ‌ها)", "Tags")}
        subtitle={text(
          `${num(tags.length)} برچسب ثبت‌شده · ${num(filteredTags.length)} نمایش‌داده‌شده`,
          `${String(tags.length).padStart(2, "0")} in registry · ${filteredTags.length} shown · slug = identity`,
        )}
        actions={
          <>
            <Button
              variant="neutral"
              size="sm"
              onClick={() => setSyncOpen(true)}
              disabled={syncing}
            >
              <RefreshCw className={syncing ? "animate-spin" : undefined} aria-hidden />
              {text("همگام‌سازی تگ‌های استاندارد", "Sync standard tags")}
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden /> {text("تگ جدید", "New tag")}
            </Button>
          </>
        }
      />

      <AdminFilterBar aria-label={text("فیلتر برچسب‌ها", "Filter tags")} data-number-locale={isFa ? undefined : "latin"}>
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            value={query}
            onChange={(event) => { setPage(1); setQuery(event.target.value); }}
            placeholder={text("جستجوی نام فارسی، انگلیسی یا اسلاگ…", "Search Persian, English, or slug…")}
            aria-label={text("جستجوی برچسب‌ها", "Search tags by Persian name, English name, or slug")}
            className="h-10 ps-9 font-body text-xs"
          />
        </div>
        <div className="flex items-center gap-2 font-body text-xs font-bold">
          <span className="text-ink-soft">{text("گروه", "Group")}</span>
          <Select value={groupFilter} onValueChange={(next) => { setPage(1); setGroupFilter(next); }}>
            <SelectTrigger aria-label={text("فیلتر گروه برچسب", "Filter tags by group")} size="sm" className="h-10 w-52 font-body text-xs font-bold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="font-body text-xs">
              <SelectItem value="all">{text("همه گروه‌ها", "All groups")} · {num(tags.length)}</SelectItem>
              <SelectItem value="unassigned">{text("بدون گروه", "Unassigned")} · {num(groupCount(null))}</SelectItem>
              {TAG_GROUPS.map((group) => (
                <SelectItem key={group.value} value={group.value}>
                  {isFa ? group.nameFa : group.nameEn} · {num(groupCount(group.value))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </AdminFilterBar>

      {loadError && (
        <AdminErrorCard
          message={text("بارگذاری برچسب‌ها ناموفق بود. اتصال را بررسی و دوباره تلاش کنید.", "Could not load the tag registry. Check the connection and retry.")}
          onRetry={() => void load()}
        />
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={filteredTags.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-2 md:hidden" aria-label="Tag registry">
        {loading && (
          <Surface asChild variant="raised-sm" className="p-5 text-center">
            <li><LoaderCircle className="mx-auto h-5 w-5 animate-spin text-ink-soft" aria-label="Loading tags" /></li>
          </Surface>
        )}
        {!loading && !loadError && filteredTags.length === 0 && (
          <li>
            <AdminEmptyState
              icon={<Tags className="size-6" aria-hidden />}
              message={tags.length ? "No tags match these filters." : "The tag registry is empty."}
              action={
                (query || groupFilter !== "all") ? (
                  <Button variant="outline" size="xs" onClick={() => { setPage(1); setQuery(""); setGroupFilter("all"); }}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          </li>
        )}
        {!loading && !loadError && visibleTags.map((tag) => (
          <Surface asChild key={tag.id} variant="raised-sm" className="min-w-0 space-y-3 p-3">
            <li>
              {editing?.id === tag.id ? (
                <div className="space-y-2">
                  <Input dir="rtl" value={editing.nameFa} onChange={(event) => setEditing({ ...editing, nameFa: event.target.value })} aria-label={`Persian name for ${tag.slug}`} className="h-9 text-right text-xs" />
                  <Input value={editing.nameEn} onChange={(event) => setEditing({ ...editing, nameEn: event.target.value })} aria-label={`English name for ${tag.slug}`} className="h-9 font-mono text-xs" />
                  <TagGroupSelect value={editing.group} onChange={(group) => setEditing({ ...editing, group })} label={`Tag group for ${tag.slug}`} />
                </div>
              ) : (
                <div dir="rtl" className="break-words text-sm font-semibold">
                  {tag.nameFa} <span dir="ltr" className="ms-2 font-mono text-[10px] text-ink-soft">/ {tag.nameEn}</span>
                </div>
              )}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs" data-number-locale="latin">
                <div><dt className="text-[10px] text-ink-soft">Slug</dt><dd dir="ltr" className="break-all font-mono">/{tag.slug}</dd></div>
                <div><dt className="text-[10px] text-ink-soft">Group</dt><dd>{editing?.id === tag.id ? "Editing" : tagGroupLabel(tag.group)}</dd></div>
                <div className="col-span-2">
                  <dt className="text-[10px] text-ink-soft">Used in</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="outline" size="xs">rec {String(tag.usage.recipes).padStart(2, "0")}</Badge>
                    <Badge variant="outline" size="xs">log {String(tag.usage.articles).padStart(2, "0")}</Badge>
                    <Badge variant="outline" size="xs">shop {String(tag.usage.products).padStart(2, "0")}</Badge>
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2">
                {editing?.id === tag.id ? (
                  <>
                    <Button variant="success" size="sm" onClick={() => void saveEdit()} disabled={busy === "edit"} className="flex-1">Save</Button>
                    <Button variant="neutral" size="sm" onClick={() => setEditing(null)} className="flex-1"><X aria-hidden />Cancel</Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setEditing({ id: tag.id, nameFa: tag.nameFa, nameEn: tag.nameEn, group: tag.group ?? "" })} className="flex-1">Edit</Button>
                    <Button variant="destructive" size="sm" onClick={() => setPendingDelete(tag)} aria-label={`Delete ${tag.nameEn}`} className="flex-1">Delete</Button>
                  </>
                )}
              </div>
            </li>
          </Surface>
        ))}
      </ul>

      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed" data-number-locale={isFa ? undefined : "latin"}>
        <colgroup>
          <col className="w-[27%]" />
          <col className="w-[21%]" />
          <col className="w-[18%]" />
          <col className="w-[18%]" />
          <col className="w-[16%]" />
        </colgroup>
        <caption className="sr-only">{text("فهرست برچسب‌ها", "Tag registry")}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{text("نام (فارسی / انگلیسی)", "Name (fa / en)")}</TableHead>
            <TableHead>{text("اسلاگ", "Slug")}</TableHead>
            <TableHead>{text("گروه", "Group")}</TableHead>
            <TableHead>{text("تعداد استفاده", "Used in")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow><TableCell colSpan={5} className="px-4 py-8 text-center"><LoaderCircle className="mx-auto h-5 w-5 animate-spin text-ink-soft" aria-label="Loading tags" /></TableCell></TableRow>
          )}
          {!loading && !loadError && filteredTags.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="p-4">
                <AdminEmptyState
                  icon={<Tags className="size-6" aria-hidden />}
                  message={tags.length ? text("برچسبی با این فیلتر پیدا نشد.", "No tags match these filters.") : text("فهرست برچسب‌ها خالی است.", "The tag registry is empty.")}
                  action={
                    (query || groupFilter !== "all") ? (
                      <Button variant="outline" size="xs" onClick={() => { setPage(1); setQuery(""); setGroupFilter("all"); }}>
                        {text("پاک کردن فیلترها", "Clear filters")}
                      </Button>
                    ) : undefined
                  }
                />
              </TableCell>
            </TableRow>
          )}
          {visibleTags.map((tag) => (
            <TableRow key={tag.id}>
              <TableCell>
                {editing?.id === tag.id ? (
                  <div className="grid min-w-0 grid-cols-2 gap-1.5">
                    <Input dir="rtl" value={editing.nameFa} onChange={(event) => setEditing({ ...editing, nameFa: event.target.value })} aria-label={`Persian name for ${tag.slug}`} className="h-8 w-full min-w-0 text-right text-xs" />
                    <Input value={editing.nameEn} onChange={(event) => setEditing({ ...editing, nameEn: event.target.value })} aria-label={`English name for ${tag.slug}`} className="h-8 w-full min-w-0 font-mono text-xs" />
                  </div>
                ) : (
                  <span dir="rtl" className="text-sm font-semibold">
                    {tag.nameFa} <span dir="ltr" className="font-mono text-[10px] text-ink-soft">/ {tag.nameEn}</span>
                  </span>
                )}
              </TableCell>
              <TableCell dir="ltr" className="break-all font-mono text-xs text-ink-soft">/{tag.slug}</TableCell>
              <TableCell>
                {editing?.id === tag.id ? (
                  <TagGroupSelect
                    value={editing.group}
                    onChange={(group) => setEditing({ ...editing, group })}
                    label={`Tag group for ${tag.slug}`}
                  />
                ) : (
                  <Badge variant="muted" size="xs">
                    {tagGroupLabel(tag.group)}
                  </Badge>
                )}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  <Badge variant="outline" size="xs">{text("دستور", "rec")} {num(tag.usage.recipes)}</Badge>
                  <Badge variant="outline" size="xs">{text("مقاله", "log")} {num(tag.usage.articles)}</Badge>
                  <Badge variant="outline" size="xs">{text("کالا", "shop")} {num(tag.usage.products)}</Badge>
                </div>
              </TableCell>
              <TableCell className="text-end">
                {editing?.id === tag.id ? (
                  <div className="flex justify-end gap-1.5">
                    <Button variant="success" size="xs" onClick={() => void saveEdit()} disabled={busy === "edit"}>{text("ذخیره", "Save")}</Button>
                    <Button variant="neutral" size="xs" onClick={() => setEditing(null)}><X aria-hidden />{text("انصراف", "Cancel")}</Button>
                  </div>
                ) : (
                  <div className="flex justify-end gap-1.5">
                    <Button variant="outline" size="xs" onClick={() => setEditing({ id: tag.id, nameFa: tag.nameFa, nameEn: tag.nameEn, group: tag.group ?? "" })}>
                      {text("ویرایش", "Edit")}
                    </Button>
                    <Button variant="destructive" size="xs" onClick={() => setPendingDelete(tag)} aria-label={`Delete ${tag.nameEn}`}>
                      {text("حذف", "Delete")}
                    </Button>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filteredTags.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <AlertDialog open={createOpen} onOpenChange={setCreateOpen}>
        <AlertDialogContent className="max-w-sm" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New tag</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-ink-soft">
              Choose bilingual labels and a group. The permanent slug is generated from the English name and stays stable after creation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form id="create-tag-form" onSubmit={(event) => void create(event)} className="space-y-3 font-mono text-xs" aria-label="create tag">
            <div className="space-y-1">
              <Label htmlFor="tag-name-fa" className="font-mono text-[10px] uppercase">نام فارسی *</Label>
              <Input id="tag-name-fa" dir="rtl" value={newTag.nameFa} onChange={(event) => setNewTag((tag) => ({ ...tag, nameFa: event.target.value }))} required maxLength={60} className="h-9 text-right text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tag-name-en" className="font-mono text-[10px] uppercase">English name</Label>
              <Input id="tag-name-en" value={newTag.nameEn} onChange={(event) => setNewTag((tag) => ({ ...tag, nameEn: event.target.value }))} maxLength={60} className="h-9 font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label className="font-mono text-[10px] uppercase">Group</Label>
              <TagGroupSelect value={newTag.group} onChange={(group) => setNewTag((tag) => ({ ...tag, group }))} label="New tag group" />
            </div>
          </form>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button type="submit" form="create-tag-form" size="sm" disabled={busy === "create" || !newTag.nameFa.trim()}>
              {busy === "create" ? <LoaderCircle className="animate-spin" aria-hidden /> : "Create"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={syncOpen} onOpenChange={setSyncOpen}>
        <AlertDialogContent className="max-w-md" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Sync standard tags?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-ink-soft">
              This adds missing standard tags and refreshes bilingual names and groups for their known slugs. It does not delete tags or change recipe, article, or product assignments. Any custom name or group set on a standard slug will be replaced.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button size="sm" onClick={() => void syncStandardTags()} disabled={syncing}>
              {syncing ? <LoaderCircle className="animate-spin" aria-hidden /> : "Sync standard tags"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              {pendingDelete && pendingDelete.usage.total > 0 ? "Tag is IN USE — delete anyway?" : "Delete tag?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pendingDelete && (
                <>
                  /{pendingDelete.slug} is used in{" "}
                  <strong className="text-ink">
                    {pendingDelete.usage.recipes} recipes · {pendingDelete.usage.articles} articles · {pendingDelete.usage.products} products
                  </strong>
                  . Deleting it removes the tag from those items and revalidates public tag pages.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" size="sm" onClick={() => void doDelete(true)} disabled={busy === "delete"}>
              {busy === "delete" ? <LoaderCircle className="animate-spin" aria-hidden /> : pendingDelete?.usage.total ? "Force delete" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
