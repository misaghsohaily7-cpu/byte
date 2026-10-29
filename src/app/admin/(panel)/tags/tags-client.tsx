"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, RefreshCw, Search, Tags, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

const fieldClass = "h-9 border-2 border-ink bg-cream text-sm";
const selectClass = "h-9 min-w-44 border-2 border-ink bg-cream px-2 font-mono text-[11px] font-bold";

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
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={selectClass}
    >
      <option value="">بدون گروه · Unassigned</option>
      {TAG_GROUPS.map((group) => (
        <option key={group.value} value={group.value}>
          {group.nameFa} · {group.nameEn}
        </option>
      ))}
    </select>
  );
}

/** Admin registry for bilingual tags, their semantic group, and usage. */
export function TagsClient() {
  const { toast } = useToast();
  const [tags, setTags] = useState<TagRow[]>([]);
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
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Tags</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(tags.length).padStart(2, "0")} in registry · {filteredTags.length} shown · slug = identity
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setSyncOpen(true)}
            disabled={syncing}
            className="min-h-[40px] gap-2 font-mono text-[10px] tracking-wider"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden />
            Sync standard tags
          </Button>
          <Button
            onClick={() => setCreateOpen(true)}
            className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" aria-hidden /> New tag
          </Button>
        </div>
      </div>

      <section className="surface-raised space-y-3 p-3 sm:p-4" aria-label="Filter tags">
        <div className="grid gap-3 sm:grid-cols-[minmax(16rem,1fr)_auto]">
          <label className="relative block">
            <span className="sr-only">Search tags by Persian name, English name, or slug</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Persian, English, or slug…"
              className="h-10 border-2 border-ink bg-cream pl-9 font-mono text-xs"
            />
          </label>
          <label className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
            <span>Group</span>
            <select
              aria-label="Filter tags by group"
              value={groupFilter}
              onChange={(event) => setGroupFilter(event.target.value)}
              className={selectClass}
            >
              <option value="all">All groups · {tags.length}</option>
              <option value="unassigned">Unassigned · {groupCount(null)}</option>
              {TAG_GROUPS.map((group) => (
                <option key={group.value} value={group.value}>
                  {group.nameEn} · {groupCount(group.value)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-brand-deep bg-surface p-3 text-sm">
            <p className="text-ink">Could not load the tag registry. Check the connection and retry.</p>
            <Button variant="destructive" size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        )}
      </section>

      <div className="surface-raised">
        <div className="max-h-[min(70vh,48rem)] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <caption className="sr-only">Tag registry</caption>
            <thead>
              <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Name (fa / en)</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Slug</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Group</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} className="px-4 py-8 text-center"><LoaderCircle className="mx-auto h-5 w-5 animate-spin text-ink-soft" aria-label="Loading tags" /></td></tr>
              )}
              {!loading && !loadError && filteredTags.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center">
                    <Tags className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                    <p className="font-mono text-xs text-ink-soft">
                      {tags.length ? "No tags match these filters." : "The tag registry is empty."}
                    </p>
                    {(query || groupFilter !== "all") && (
                      <Button variant="link" onClick={() => { setQuery(""); setGroupFilter("all"); }} className="mt-2 font-mono text-[10px]">
                        Clear filters
                      </Button>
                    )}
                  </td>
                </tr>
              )}
              {filteredTags.map((tag) => (
                <tr key={tag.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                  <td className="px-4 py-2.5">
                    {editing?.id === tag.id ? (
                      <div className="flex gap-1.5">
                        <Input dir="rtl" value={editing.nameFa} onChange={(event) => setEditing({ ...editing, nameFa: event.target.value })} aria-label={`Persian name for ${tag.slug}`} className="h-8 w-36 border-2 border-ink bg-cream text-right text-xs" />
                        <Input value={editing.nameEn} onChange={(event) => setEditing({ ...editing, nameEn: event.target.value })} aria-label={`English name for ${tag.slug}`} className="h-8 w-36 border-2 border-ink bg-cream font-mono text-xs" />
                      </div>
                    ) : (
                      <span dir="rtl" className="text-sm font-semibold">
                        {tag.nameFa} <span className="font-mono text-[10px] text-ink-soft">/ {tag.nameEn}</span>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">/{tag.slug}</td>
                  <td className="px-4 py-2.5">
                    {editing?.id === tag.id ? (
                      <TagGroupSelect
                        value={editing.group}
                        onChange={(group) => setEditing({ ...editing, group })}
                        label={`Tag group for ${tag.slug}`}
                      />
                    ) : (
                      <span className="inline-flex border border-line bg-surface-dim px-2 py-1 font-mono text-[10px] font-semibold">
                        {tagGroupLabel(tag.group)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1 font-mono text-[9px] font-bold uppercase tracking-wider">
                      <span className="border border-ink px-1 py-0.5">rec {String(tag.usage.recipes).padStart(2, "0")}</span>
                      <span className="border border-ink px-1 py-0.5">log {String(tag.usage.articles).padStart(2, "0")}</span>
                      <span className="border border-ink px-1 py-0.5">shop {String(tag.usage.products).padStart(2, "0")}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {editing?.id === tag.id ? (
                      <div className="flex gap-1.5">
                        <Button variant="outline" onClick={() => void saveEdit()} disabled={busy === "edit"} className="h-8 min-h-8 min-w-[72px] px-2 font-mono text-[10px] font-bold uppercase">Save</Button>
                        <Button variant="outline" onClick={() => setEditing(null)} className="h-8 min-h-8 min-w-[72px] px-2 font-mono text-[10px] uppercase"><X className="h-3.5 w-3.5" aria-hidden />Cancel</Button>
                      </div>
                    ) : (
                      <div className="flex gap-1.5">
                        <Button
                          variant="outline"
                          onClick={() => setEditing({ id: tag.id, nameFa: tag.nameFa, nameEn: tag.nameEn, group: tag.group ?? "" })}
                          className="h-8 min-h-8 min-w-[72px] px-2 font-mono text-[10px] font-bold uppercase"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => setPendingDelete(tag)}
                          aria-label={`Delete ${tag.nameEn}`}
                          className="h-8 min-h-8 min-w-[72px] px-2 font-mono text-[10px] font-bold uppercase"
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog open={createOpen} onOpenChange={setCreateOpen}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New tag</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-ink-soft">
              Choose bilingual labels and a group. The permanent slug is generated from the English name and stays stable after creation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form id="create-tag-form" onSubmit={(event) => void create(event)} className="space-y-3 font-mono text-xs" aria-label="create tag">
            <div className="space-y-1">
              <Label htmlFor="tag-name-fa" className="font-mono text-[10px] uppercase">نام فارسی *</Label>
              <Input id="tag-name-fa" dir="rtl" value={newTag.nameFa} onChange={(event) => setNewTag((tag) => ({ ...tag, nameFa: event.target.value }))} required maxLength={60} className={`${fieldClass} text-right`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tag-name-en" className="font-mono text-[10px] uppercase">English name</Label>
              <Input id="tag-name-en" value={newTag.nameEn} onChange={(event) => setNewTag((tag) => ({ ...tag, nameEn: event.target.value }))} maxLength={60} className={`${fieldClass} font-mono`} />
            </div>
            <div className="space-y-1">
              <Label className="font-mono text-[10px] uppercase">Group</Label>
              <TagGroupSelect value={newTag.group} onChange={(group) => setNewTag((tag) => ({ ...tag, group }))} label="New tag group" />
            </div>
          </form>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <Button type="submit" form="create-tag-form" disabled={busy === "create" || !newTag.nameFa.trim()} className="border-2 border-ink bg-brand-deep font-mono text-xs uppercase text-surface hover:bg-brand-deep">
              {busy === "create" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={syncOpen} onOpenChange={setSyncOpen}>
        <AlertDialogContent className="max-w-md surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Sync standard tags?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-ink-soft">
              This adds missing standard tags and refreshes bilingual names and groups for their known slugs. It does not delete tags or change recipe, article, or product assignments. Any custom name or group set on a standard slug will be replaced.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <Button onClick={() => void syncStandardTags()} disabled={syncing} className="font-mono text-xs uppercase">
              {syncing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Sync standard tags"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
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
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void doDelete(true)} disabled={busy === "delete"} className="font-mono text-xs uppercase">
              {busy === "delete" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : pendingDelete?.usage.total ? "Force delete" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
