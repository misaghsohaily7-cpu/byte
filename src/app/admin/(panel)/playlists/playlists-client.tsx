"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, BookOpenText, ChefHat, ListVideo, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { AdminPlaylist, AdminPlaylistSetup } from "@/lib/repositories/playlists";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type EntryDraft = { type: "recipe" | "article"; contentId: string };
type PlaylistDraft = {
  id?: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  published: boolean;
  items: EntryDraft[];
};

const blankDraft = (): PlaylistDraft => ({
  slug: "",
  titleFa: "",
  titleEn: "",
  descriptionFa: "",
  descriptionEn: "",
  published: false,
  items: [],
});

function toDraft(playlist: AdminPlaylist): PlaylistDraft {
  return {
    id: playlist.id,
    slug: playlist.slug,
    titleFa: playlist.titleFa,
    titleEn: playlist.titleEn,
    descriptionFa: playlist.descriptionFa ?? "",
    descriptionEn: playlist.descriptionEn ?? "",
    published: playlist.published,
    items: playlist.items.map(({ type, id }) => ({ type, contentId: id })),
  };
}

export function PlaylistsClient({ initial }: { initial: AdminPlaylistSetup }) {
  const { toast } = useToast();
  const [setup, setSetup] = useState(initial);
  const [draft, setDraft] = useState<PlaylistDraft | null>(null);
  const [kind, setKind] = useState<"recipe" | "article">("recipe");
  const [contentId, setContentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [playlistPage, setPlaylistPage] = useState(1);
  const [playlistPageSize, setPlaylistPageSize] = useState(10);

  const safePlaylistPage = Math.min(playlistPage, Math.max(1, Math.ceil(setup.playlists.length / playlistPageSize)));

  const options = kind === "recipe" ? setup.recipes : setup.articles;
  const draftItems = useMemo(() => draft?.items.map((entry) => {
    const choice = (entry.type === "recipe" ? setup.recipes : setup.articles).find((item) => item.id === entry.contentId);
    return { ...entry, choice };
  }) ?? [], [draft?.items, setup.articles, setup.recipes]);
  const hasUnpublishedItems = draftItems.some((item) => !item.choice?.public);
  const cannotPublish = draft?.published && (draft.items.length === 0 || hasUnpublishedItems);

  function startNew() {
    setDraft(blankDraft());
    setContentId("");
  }

  function openPlaylist(playlist: AdminPlaylist) {
    setDraft(toDraft(playlist));
    setContentId("");
  }

  function patchDraft<K extends keyof PlaylistDraft>(key: K, value: PlaylistDraft[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current);
  }

  function addItem() {
    if (!draft || !contentId) return;
    if (draft.items.some((item) => item.type === kind && item.contentId === contentId)) {
      toast({ title: "This item is already in the playlist", variant: "destructive" });
      return;
    }
    patchDraft("items", [...draft.items, { type: kind, contentId }]);
    setContentId("");
  }

  function moveItem(index: number, offset: -1 | 1) {
    if (!draft) return;
    const next = [...draft.items];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patchDraft("items", next);
  }

  async function refreshSetup(): Promise<AdminPlaylistSetup> {
    const response = await fetch("/api/admin/playlists", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not reload playlists");
    const next = await response.json() as AdminPlaylistSetup;
    setSetup(next);
    return next;
  }

  async function savePlaylist() {
    if (!draft) return;
    setBusy(true);
    try {
      const { id, ...body } = draft;
      const response = await fetch(id ? `/api/admin/playlists/${id}` : "/api/admin/playlists", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        const messages: Record<string, string> = {
          invalid_input: "Complete the required fields and add at least one item before publishing.",
          slug_taken: "That URL slug is already in use.",
          unpublished_item: "Publish every linked recipe and article before publishing this playlist.",
          content_missing: "A linked item no longer exists. Remove it and try again.",
        };
        throw new Error(messages[result.error ?? ""] ?? "Playlist could not be saved.");
      }
      const result = await response.json() as { id?: string };
      const nextSetup = await refreshSetup();
      const savedId = id ?? result.id;
      const saved = savedId ? nextSetup.playlists.find((item) => item.id === savedId) : undefined;
      if (saved) setDraft(toDraft(saved));
      else if (savedId) setDraft({ ...draft, id: savedId });
      toast({ title: "Playlist saved" });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Playlist could not be saved", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function deletePlaylist() {
    if (!draft?.id || !window.confirm("Delete this playlist?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/playlists/${draft.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Playlist could not be deleted");
      await refreshSetup();
      setDraft(null);
      toast({ title: "Playlist deleted" });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Playlist could not be deleted", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" dir="ltr">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Content playlists</h1>
          <p className="mt-1 font-mono text-[11px] text-ink-soft">
            Curate ordered paths across published recipes and articles. No sample playlists are preloaded.
          </p>
        </div>
        <Button onClick={startNew} className="gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep">
          <Plus className="size-4" aria-hidden /> New playlist
        </Button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(15rem,0.75fr)_minmax(0,1.6fr)]">
        <section className="surface-raised-sm p-3" aria-label="Existing playlists">
          <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-line pb-2">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest">Playlists</h2>
            <span className="font-mono text-[10px] text-ink-soft">{setup.playlists.length}</span>
          </div>
          {setup.playlists.length ? (
            <>
            <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.playlists.length} onPageChange={setPlaylistPage} onPageSizeChange={(size) => { setPlaylistPage(1); setPlaylistPageSize(size); }} />
            <ul className="space-y-1">
              {sliceAdminPage(setup.playlists, safePlaylistPage, playlistPageSize).map((playlist) => (
                <li key={playlist.id}>
                  <button
                    type="button"
                    onClick={() => openPlaylist(playlist)}
                    aria-current={draft?.id === playlist.id ? "true" : undefined}
                    className="flex min-h-12 w-full items-center justify-between gap-3 border-2 border-transparent px-2.5 text-start hover:border-line hover:bg-cream aria-[current=true]:border-ink aria-[current=true]:bg-mustard aria-[current=true]:text-ink-on-accent"
                  >
                    <span className="min-w-0">
                      <span dir="rtl" className="block truncate text-sm font-bold">{playlist.titleFa}</span>
                      <span className="block truncate font-mono text-[10px]">/{playlist.slug} · {playlist.items.length} items</span>
                    </span>
                    <span className="shrink-0 font-mono text-[9px] font-bold uppercase">{playlist.published ? "Live" : "Draft"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.playlists.length} onPageChange={setPlaylistPage} onPageSizeChange={(size) => { setPlaylistPage(1); setPlaylistPageSize(size); }} />
            </>
          ) : (
            <p className="py-7 text-center font-mono text-xs text-ink-soft">No playlists yet.</p>
          )}
        </section>

        {draft ? (
          <section className="surface-raised-sm space-y-4 p-4 sm:p-5" aria-label="Playlist editor">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
              <div>
                <h2 className="font-mono text-sm font-bold uppercase tracking-widest">{draft.id ? "Edit playlist" : "New playlist"}</h2>
                <p className="mt-1 font-mono text-[10px] text-ink-soft">{draft.items.length} ordered items</p>
              </div>
              {draft.id && (
                <Button variant="outline" onClick={() => void deletePlaylist()} disabled={busy} className="gap-1.5 border-2 border-brand-deep text-brand-deep">
                  <Trash2 className="size-3.5" aria-hidden /> Delete
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                Persian title
                <Input dir="rtl" value={draft.titleFa} onChange={(event) => patchDraft("titleFa", event.target.value)} maxLength={160} />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                English title
                <Input value={draft.titleEn} onChange={(event) => patchDraft("titleEn", event.target.value)} maxLength={160} />
              </label>
            </div>
            <label className="block space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
              URL slug
              <Input dir="ltr" value={draft.slug} onChange={(event) => patchDraft("slug", event.target.value.toLowerCase().replace(/\s+/g, "-"))} maxLength={100} placeholder="a-short-english-name" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                Persian description
                <textarea dir="rtl" value={draft.descriptionFa} onChange={(event) => patchDraft("descriptionFa", event.target.value)} maxLength={1200} rows={3} className="w-full border-2 border-ink bg-cream px-3 py-2 font-body text-sm text-ink shadow-hard-sm" />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                English description
                <textarea value={draft.descriptionEn} onChange={(event) => patchDraft("descriptionEn", event.target.value)} maxLength={1200} rows={3} className="w-full border-2 border-ink bg-cream px-3 py-2 font-body text-sm text-ink shadow-hard-sm" />
              </label>
            </div>

            <div className="border-t-2 border-line pt-4">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest">Add content in sequence</h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                <select aria-label="Content type" value={kind} onChange={(event) => { setKind(event.target.value as "recipe" | "article"); setContentId(""); }} className="h-11 min-w-0 border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
                  <option value="recipe">Recipe</option>
                  <option value="article">Article</option>
                </select>
                <select aria-label="Choose content" value={contentId} onChange={(event) => setContentId(event.target.value)} className="h-11 min-w-0 border-2 border-ink bg-cream px-2 text-sm shadow-hard-sm">
                  <option value="">Choose a {kind}…</option>
                  {options.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.titleFa} · {item.titleEn}{item.public ? "" : " (not public yet)"}
                    </option>
                  ))}
                </select>
                <Button type="button" onClick={addItem} disabled={!contentId} className="gap-1.5 border-2 border-ink bg-mustard font-mono text-[10px] font-bold uppercase text-ink-on-accent shadow-hard-sm hover:bg-mustard">
                  <Plus className="size-4" aria-hidden /> Add
                </Button>
              </div>

              <ol className="mt-3 space-y-2">
                {draftItems.map((item, index) => {
                  const Icon = item.type === "recipe" ? ChefHat : BookOpenText;
                  return (
                    <li key={`${item.type}:${item.contentId}`} className="flex min-w-0 items-center gap-2 border-2 border-line bg-cream p-2">
                      <span dir="ltr" className="w-7 shrink-0 font-mono text-[10px] font-bold text-ink-soft">{String(index + 1).padStart(2, "0")}</span>
                      <Icon className="size-4 shrink-0 text-[var(--vertical-primary)]" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span dir="rtl" className="block truncate text-sm font-semibold">{item.choice?.titleFa ?? "Missing item"}</span>
                        <span className="block truncate font-mono text-[9px] text-ink-soft">{item.type.toUpperCase()} · {item.choice?.titleEn ?? item.contentId} {!item.choice?.public && <span className="text-brand-deep">· not public</span>}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button type="button" variant="outline" size="icon" onClick={() => moveItem(index, -1)} disabled={index === 0} aria-label={`Move item ${index + 1} up`} className="size-11 min-h-11 border-2 border-ink">
                          <ArrowUp className="size-3.5" aria-hidden />
                        </Button>
                        <Button type="button" variant="outline" size="icon" onClick={() => moveItem(index, 1)} disabled={index === draftItems.length - 1} aria-label={`Move item ${index + 1} down`} className="size-11 min-h-11 border-2 border-ink">
                          <ArrowDown className="size-3.5" aria-hidden />
                        </Button>
                        <Button type="button" variant="outline" size="icon" onClick={() => patchDraft("items", draft.items.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove item ${index + 1}`} className="size-11 min-h-11 border-2 border-brand-deep text-brand-deep">
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    </li>
                  );
                })}
                {draft.items.length === 0 && <li className="border-2 border-dashed border-line p-5 text-center font-mono text-xs text-ink-soft">Add recipe and article links above to define the sequence.</li>}
              </ol>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
              <label className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
                <input type="checkbox" checked={draft.published} onChange={(event) => patchDraft("published", event.target.checked)} className="size-4 accent-leaf-deep" />
                Publish playlist
              </label>
              {cannotPublish && <p role="alert" className="w-full font-mono text-[10px] text-brand-deep">{draft.items.length === 0 ? "Add at least one link before publishing." : "Publish every linked item first, then publish this playlist."}</p>}
              <Button onClick={() => void savePlaylist()} disabled={busy || Boolean(cannotPublish)} className="gap-2 border-2 border-ink bg-leaf-deep font-mono text-[10px] font-bold uppercase text-surface shadow-hard-sm hover:bg-leaf-deep">
                <Save className="size-4" aria-hidden /> {busy ? "Saving…" : "Save playlist"}
              </Button>
            </div>
          </section>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 border-2 border-dashed border-line p-8 text-center">
            <ListVideo className="size-8 text-ink-soft" aria-hidden />
            <p className="max-w-[45ch] font-mono text-xs leading-6 text-ink-soft">Choose a playlist to edit or create one. Add linked recipes and articles in the order you want readers to follow.</p>
          </div>
        )}
      </div>
    </div>
  );
}
