"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Plus, Tags } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

type TagRow = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  usage: { recipes: number; articles: number; products: number; total: number };
};

/**
 * TAGS manager (R4b-2) — inline edit (name fa/en), create, delete with
 * in-use warning (usage counts shown; force-confirm for used tags).
 * is_flour/is_water-style derivation note: tags carry no flags — their slug
 * IS the identity, names are labels.
 */
export function TagsClient() {
  const { toast } = useToast();
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id: string; nameFa: string; nameEn: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTag, setNewTag] = useState({ nameFa: "", nameEn: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TagRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/tags");
      const data = (await res.json()) as { tags?: TagRow[] };
      setTags(data.tags ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!newTag.nameFa.trim()) return;
    setBusy("create");
    try {
      const res = await fetch("/api/admin/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: newTag.nameFa.trim(), nameEn: newTag.nameEn.trim() || undefined }),
      });
      if (res.status === 201) {
        toast({ title: "Tag created" });
        setCreateOpen(false);
        setNewTag({ nameFa: "", nameEn: "" });
        await load();
      } else {
        toast({ title: "Create failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy("edit");
    try {
      const res = await fetch(`/api/admin/tags/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: editing.nameFa.trim(), nameEn: editing.nameEn.trim() }),
      });
      if (res.ok) {
        toast({ title: "Tag updated" });
        setEditing(null);
        await load();
      } else {
        toast({ title: "Update failed (slug clash?)", variant: "destructive" });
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

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Tags</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            {String(tags.length).padStart(2, "0")} in registry · slug = identity, names = labels
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep">
          <Plus className="h-4 w-4" aria-hidden /> New tag
        </Button>
      </div>

      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="max-h-[34rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Tag registry</caption>
            <thead>
              <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Name (fa / en)</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Slug</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={4} className="px-4 py-6 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden /></td></tr>
              )}
              {!loading && tags.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center"><Tags className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden /><p className="font-mono text-xs text-ink-soft">empty registry</p></td></tr>
              )}
              {tags.map((t) => (
                <tr key={t.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                  <td className="px-4 py-2.5">
                    {editing?.id === t.id ? (
                      <div className="flex gap-1.5">
                        <Input dir="rtl" value={editing.nameFa} onChange={(e) => setEditing({ ...editing, nameFa: e.target.value })} aria-label="tag name fa" className="h-8 w-28 border-2 border-ink bg-cream text-right text-xs" />
                        <Input value={editing.nameEn} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} aria-label="tag name en" className="h-8 w-28 border-2 border-ink bg-cream font-mono text-xs" />
                      </div>
                    ) : (
                      <span dir="rtl" className="text-sm font-semibold">{t.nameFa} <span className="font-mono text-[10px] text-ink-soft">/ {t.nameEn}</span></span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">/{t.slug}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1 font-mono text-[9px] font-bold uppercase tracking-wider">
                      <span className="border border-ink px-1 py-0.5">rec {String(t.usage.recipes).padStart(2, "0")}</span>
                      <span className="border border-ink px-1 py-0.5">log {String(t.usage.articles).padStart(2, "0")}</span>
                      <span className="border border-ink px-1 py-0.5">shop {String(t.usage.products).padStart(2, "0")}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {editing?.id === t.id ? (
                      <div className="flex gap-1">
                        <Button variant="outline" onClick={() => void saveEdit()} disabled={busy === "edit"} className="min-h-[30px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">save</Button>
                        <Button variant="outline" onClick={() => setEditing(null)} className="min-h-[30px] border-2 border-line bg-cream px-2 font-mono text-[10px] uppercase">✕</Button>
                      </div>
                    ) : (
                      <div className="flex gap-1">
                        <Button variant="outline" onClick={() => setEditing({ id: t.id, nameFa: t.nameFa, nameEn: t.nameEn })} className="min-h-[30px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">edit</Button>
                        <Button variant="outline" onClick={() => setPendingDelete(t)} className={cn("min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase", t.usage.total > 0 ? "border-brand-deep text-brand-deep" : "border-ink text-ink-soft")}>delete</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* create dialog */}
      <AlertDialog open={createOpen} onOpenChange={setCreateOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New tag</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <form onSubmit={create} className="space-y-2 font-mono text-xs" aria-label="create tag">
                <div className="space-y-1">
                  <Label className="font-mono text-[10px] uppercase">نام فارسی *</Label>
                  <Input dir="rtl" value={newTag.nameFa} onChange={(e) => setNewTag((t) => ({ ...t, nameFa: e.target.value }))} required className="h-9 border-2 border-ink bg-cream text-right" />
                </div>
                <div className="space-y-1">
                  <Label className="font-mono text-[10px] uppercase">English name</Label>
                  <Input value={newTag.nameEn} onChange={(e) => setNewTag((t) => ({ ...t, nameEn: e.target.value }))} className="h-9 border-2 border-ink bg-cream font-mono" />
                </div>
              </form>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void create(e as unknown as React.FormEvent); }} disabled={busy === "create" || !newTag.nameFa.trim()} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">Create</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* delete confirm (with in-use warning) */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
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
                  . Deleting scrubs it from every content row's tag list + tag pages revalidate.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase shadow-hard-sm">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(true); }} disabled={busy === "delete"} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">
              {busy === "delete" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : pendingDelete?.usage.total ? "Force delete" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
