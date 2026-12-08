"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookOpenText, ChefHat, ListVideo, Package, Plus, Save, Search, Trash2, Eye, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { AdminEmptyState, AdminPageHeader } from "@/components/admin/admin-ui";
import { PickMediaButton } from "@/components/admin/media-picker";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/context/language-context";
import type { AdminPlaylist, AdminPlaylistListItem, AdminPlaylistPlacement, AdminPlaylistSetup, PlaylistContentChoice, PlaylistSlot } from "@/lib/repositories/playlists";
import type { PlaylistWriteInput } from "@/lib/playlists";
import { AdminListPagination } from "@/components/admin/admin-list-pagination";

type ContentKind = "recipe" | "article" | "product";
type CollectionKind = "recipe" | "article" | "product" | "mixed";
type EntryDraft = {
  type: ContentKind;
  contentId: string;
  choice: PlaylistContentChoice | null;
  noteFa: string;
  noteEn: string;
  badgeFa: string;
  badgeEn: string;
};
type PlacementDraft = Omit<AdminPlaylistPlacement, "startsAt" | "endsAt"> & { startsAt: string; endsAt: string };
type PlaylistDraft = Omit<PlaylistWriteInput, "items" | "placements"> & {
  id?: string;
  ownerId?: string | null;
  pendingReview?: boolean;
  items: EntryDraft[];
  placements: PlacementDraft[];
};

const blankDraft = (): PlaylistDraft => ({
  slug: "", titleFa: "", titleEn: "", descriptionFa: "", descriptionEn: "",
  kind: "mixed", layout: "ordered", coverImage: "", coverAltFa: "", coverAltEn: "",
  metaTitleFa: "", metaTitleEn: "", metaDescriptionFa: "", metaDescriptionEn: "",
  socialImage: "", relatedToolIds: [], showPageAfterEnd: true, published: false, placements: [], items: [],
});

const dtLocal = (value: string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const dtIso = (value: string) => value ? new Date(value).toISOString() : null;

function toDraft(playlist: AdminPlaylist): PlaylistDraft {
  const source = playlist.pendingDraft;
  const base = source ?? playlist;
  const entries = source?.items ?? playlist.items.map(({ type, id, noteFa, noteEn, badgeFa, badgeEn }) => ({
    type,
    contentId: id,
    noteFa: noteFa ?? "",
    noteEn: noteEn ?? "",
    badgeFa: badgeFa ?? "",
    badgeEn: badgeEn ?? "",
  }));
  const choices = source ? playlist.pendingItems : playlist.items;
  const choiceByKey = new Map(choices.map((item) => [`${item.type}:${item.id}`, item]));
  const placements = source?.placements ?? playlist.placements;
  return {
    id: playlist.id, ownerId: playlist.ownerId, pendingReview: playlist.pendingReview,
    slug: base.slug, titleFa: base.titleFa, titleEn: base.titleEn,
    descriptionFa: base.descriptionFa ?? "", descriptionEn: base.descriptionEn ?? "",
    kind: base.kind, layout: base.layout, coverImage: base.coverImage ?? "",
    coverAltFa: base.coverAltFa ?? "", coverAltEn: base.coverAltEn ?? "",
    metaTitleFa: base.metaTitleFa ?? "", metaTitleEn: base.metaTitleEn ?? "",
    metaDescriptionFa: base.metaDescriptionFa ?? "", metaDescriptionEn: base.metaDescriptionEn ?? "",
    socialImage: base.socialImage ?? "",
    relatedToolIds: Array.isArray(base.relatedToolIds) ? base.relatedToolIds : [],
    showPageAfterEnd: base.showPageAfterEnd,
    published: playlist.published,
    placements: placements.map((placement) => ({ ...placement, verticalId: placement.verticalId ?? null, startsAt: dtLocal(placement.startsAt), endsAt: dtLocal(placement.endsAt) })),
    items: entries.map((item) => ({
      type: item.type,
      contentId: item.contentId,
      noteFa: item.noteFa ?? "",
      noteEn: item.noteEn ?? "",
      badgeFa: item.badgeFa ?? "",
      badgeEn: item.badgeEn ?? "",
      choice: choiceByKey.get(`${item.type}:${item.contentId}`) ?? {
        id: item.contentId, slug: "", titleFa: "محتوا حذف شده است", titleEn: "Content was deleted",
        type: item.type, public: false, missing: true,
      },
    })),
  };
}

const labelFor = (kind: ContentKind, isFa: boolean) => kind === "recipe" ? (isFa ? "دستور" : "Recipe") : kind === "article" ? (isFa ? "مقاله" : "Article") : (isFa ? "محصول" : "Product");
const iconFor = (kind: ContentKind) => kind === "recipe" ? ChefHat : kind === "article" ? BookOpenText : Package;

export function PlaylistsClient({ initial, canPublish }: { initial: AdminPlaylistSetup; canPublish: boolean }) {
  const { toast } = useToast();
  const { isFa } = useLanguage();
  const text = (fa: string, en: string) => isFa ? fa : en;
  const [setup, setSetup] = useState(initial);
  const [draft, setDraft] = useState<PlaylistDraft | null>(null);
  const [kind, setKind] = useState<ContentKind>("recipe");
  const [contentQuery, setContentQuery] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchResult, setSearchResult] = useState<{ items: PlaylistContentChoice[]; pages: number; total: number }>({ items: [], pages: 0, total: 0 });
  const [searchBusy, setSearchBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openingPlaylistId, setOpeningPlaylistId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [playlistPage, setPlaylistPage] = useState(initial.page);
  const [playlistPageSize, setPlaylistPageSize] = useState(initial.pageSize);
  const playlistRequestId = useRef(0);
  const [newPlacementSlot, setNewPlacementSlot] = useState<PlaylistSlot>("home");
  const [newVerticalId, setNewVerticalId] = useState(initial.verticals[0]?.id ?? "");

  const safePlaylistPage = setup.page;
  const draftItems = draft?.items ?? [];
  const isEditing = Boolean(draft);
  const hasUnpublishedItems = draftItems.some((item) => !item.choice?.public);
  const hasMissingItems = draftItems.some((item) => item.choice?.missing);
  const hasKindMismatch = Boolean(draft && draft.kind !== "mixed" && draftItems.some((item) => item.type !== draft.kind));
  const cannotPublish = canPublish && Boolean(draft?.published && (draftItems.length === 0 || hasUnpublishedItems || hasKindMismatch));
  const compatibleSearchItems = useMemo(() => {
    const existingKeys = new Set(draft?.items.map((entry) => `${entry.type}:${entry.contentId}`) ?? []);
    return searchResult.items.filter((item) =>
      !existingKeys.has(`${item.type}:${item.id}`) &&
      (!draft || draft.kind === "mixed" || draft.kind === item.type),
    );
  }, [draft, searchResult.items]);

  useEffect(() => {
    if (!isEditing) return;
    let controller: AbortController | null = null;
    const timer = window.setTimeout(async () => {
      controller = new AbortController();
      setSearchBusy(true);
      try {
        const params = new URLSearchParams({ type: kind, q: contentQuery, page: String(searchPage), pageSize: "20" });
        const response = await fetch(`/api/admin/playlists/search?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error("search_failed");
        const result = await response.json() as { items: PlaylistContentChoice[]; pages: number; total: number };
        if (!controller.signal.aborted) setSearchResult(result);
      } catch {
        if (!controller?.signal.aborted) setSearchResult({ items: [], pages: 0, total: 0 });
      } finally {
        if (!controller?.signal.aborted) setSearchBusy(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [contentQuery, isEditing, kind, searchPage]);

  function startNew() {
    setDraft(blankDraft());
    setContentQuery("");
    setSearchPage(1);
    setPreviewOpen(false);
  }
  async function openPlaylist(playlist: AdminPlaylistListItem) {
    setOpeningPlaylistId(playlist.id);
    try {
      const response = await fetch(`/api/admin/playlists/${playlist.id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load collection details");
      const details = await response.json() as AdminPlaylist;
      setDraft(toDraft(details));
      setContentQuery("");
      setSearchPage(1);
      setPreviewOpen(false);
    } catch {
      toast({ title: text("بارگذاری جزئیات مجموعه ناموفق بود.", "Could not load collection details."), variant: "destructive" });
    } finally {
      setOpeningPlaylistId(null);
    }
  }
  function patchDraft<K extends keyof PlaylistDraft>(key: K, value: PlaylistDraft[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current);
  }
  function addItem(item: PlaylistContentChoice) {
    if (!draft || draft.items.some((entry) => entry.type === item.type && entry.contentId === item.id)) return;
    patchDraft("items", [
      ...draft.items,
      { type: item.type, contentId: item.id, choice: item, noteFa: "", noteEn: "", badgeFa: "", badgeEn: "" },
    ]);
  }
  function patchItem(index: number, patch: Partial<Pick<EntryDraft, "noteFa" | "noteEn" | "badgeFa" | "badgeEn">>) {
    if (!draft) return;
    patchDraft("items", draft.items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }
  function moveItem(index: number, offset: -1 | 1) {
    if (!draft) return;
    const next = [...draft.items];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patchDraft("items", next);
  }
  function addPlacement() {
    if (!draft) return;
    const verticalId = newPlacementSlot === "vertical" ? newVerticalId : null;
    if (newPlacementSlot === "vertical" && !verticalId) return;
    if (draft.placements.some((placement) => placement.slot === newPlacementSlot && placement.verticalId === verticalId)) {
      toast({ title: text("این محل قبلاً اضافه شده", "This placement already exists"), variant: "destructive" });
      return;
    }
    patchDraft("placements", [...draft.placements, { slot: newPlacementSlot, verticalId, position: draft.placements.length, enabled: true, startsAt: "", endsAt: "" }]);
  }
  function patchPlacement(index: number, patch: Partial<PlacementDraft>) {
    if (!draft) return;
    patchDraft("placements", draft.placements.map((placement, i) => i === index ? { ...placement, ...patch } : placement));
  }

  async function refreshSetup(page = playlistPage, pageSize = playlistPageSize): Promise<AdminPlaylistSetup> {
    const requestId = ++playlistRequestId.current;
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const response = await fetch(`/api/admin/playlists?${params}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not reload collections");
    const next = await response.json() as AdminPlaylistSetup;
    if (requestId === playlistRequestId.current) {
      setSetup(next);
      setPlaylistPage(next.page);
      setPlaylistPageSize(next.pageSize);
    }
    return next;
  }

  async function navigatePlaylistPage(page: number, pageSize = playlistPageSize) {
    try {
      await refreshSetup(page, pageSize);
    } catch {
      toast({ title: text("بارگذاری مجموعه‌ها ناموفق بود.", "Could not load collections."), variant: "destructive" });
    }
  }

  async function savePlaylist() {
    if (!draft) return;
    setBusy(true);
    try {
      const payload = {
        slug: draft.slug, titleFa: draft.titleFa, titleEn: draft.titleEn,
        descriptionFa: draft.descriptionFa || null, descriptionEn: draft.descriptionEn || null,
        kind: draft.kind, layout: draft.layout,
        coverImage: draft.coverImage || null, coverAltFa: draft.coverAltFa || null, coverAltEn: draft.coverAltEn || null,
        metaTitleFa: draft.metaTitleFa || null, metaTitleEn: draft.metaTitleEn || null,
        metaDescriptionFa: draft.metaDescriptionFa || null, metaDescriptionEn: draft.metaDescriptionEn || null,
        socialImage: draft.socialImage || null, relatedToolIds: draft.relatedToolIds, showPageAfterEnd: draft.showPageAfterEnd,
        published: canPublish ? draft.published : false,
        items: draft.items.map(({ type, contentId, noteFa, noteEn, badgeFa, badgeEn }) => ({
          type,
          contentId,
          noteFa: noteFa.trim() || null,
          noteEn: noteEn.trim() || null,
          badgeFa: badgeFa.trim() || null,
          badgeEn: badgeEn.trim() || null,
        })),
        placements: draft.placements.map((placement) => ({ ...placement, startsAt: dtIso(placement.startsAt), endsAt: dtIso(placement.endsAt) })),
      };
      const response = await fetch(draft.id ? `/api/admin/playlists/${draft.id}` : "/api/admin/playlists", {
        method: draft.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        const messages: Record<string, string> = {
          invalid_input: text("فیلدها را بررسی کن؛ برای انتشار حداقل یک محتوای قابل نمایش لازم است.", "Check the fields. Publishing needs at least one public item."),
          slug_taken: text("این نشانی قبلاً استفاده شده است.", "That URL is already in use."),
          unpublished_item: text("برای انتشار، همهٔ محتواها باید منتشر و تأیید شده باشند.", "Every linked item must be published and approved before publication."),
          content_missing: text("یکی از محتواهای انتخاب‌شده حذف شده؛ آن را از مجموعه بردار.", "A selected item was removed. Remove it from this collection."),
          admin_publish_required: text("انتشار عمومی فقط با تأیید ادمین انجام می‌شود.", "Only an admin can publish a collection."),
          placement_missing: text("یکی از دنیاهای انتخاب‌شده دیگر وجود ندارد.", "One selected world no longer exists."),
        };
        throw new Error(messages[result.error ?? ""] ?? text("ذخیرهٔ مجموعه ناموفق بود.", "Collection could not be saved."));
      }
      const result = await response.json() as { id?: string };
      await refreshSetup(1, playlistPageSize);
      const savedId = draft.id ?? result.id;
      if (savedId) {
        const savedResponse = await fetch(`/api/admin/playlists/${savedId}`, { cache: "no-store" });
        if (!savedResponse.ok) throw new Error("Saved collection could not be reloaded");
        const saved = await savedResponse.json() as AdminPlaylist;
        setDraft(toDraft(saved));
      }
      setPreviewOpen(false);
      toast({ title: draft.id && draft.pendingReview && canPublish ? text("پیشنهاد منتشر شد", "Proposal approved and published") : canPublish ? text("مجموعه ذخیره شد", "Collection saved") : text("پیش‌نویس ذخیره شد", "Draft saved") });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : text("ذخیره ناموفق بود", "Could not save"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function discardProposal() {
    if (!draft?.id || !canPublish || !draft.pendingReview) return;
    if (!window.confirm(text("پیشنهاد ویرایش ادیتور حذف شود؟", "Discard this editor proposal?"))) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/playlists/${draft.id}/review`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not discard proposal");
      await refreshSetup(1, playlistPageSize);
      const responseAfterReview = await fetch(`/api/admin/playlists/${draft.id}`, { cache: "no-store" });
      if (!responseAfterReview.ok) throw new Error("Could not reload reviewed collection");
      setDraft(toDraft(await responseAfterReview.json() as AdminPlaylist));
      toast({ title: text("پیشنهاد کنار گذاشته شد", "Proposal discarded") });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Could not discard proposal", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function deletePlaylist() {
    if (!draft?.id || !window.confirm(text("این مجموعه حذف شود؟", "Delete this collection?"))) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/playlists/${draft.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Collection could not be deleted");
      await refreshSetup();
      setDraft(null);
      toast({ title: text("مجموعه حذف شد", "Collection deleted") });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Collection could not be deleted", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" dir="ltr" data-number-locale="latin">
      <AdminPageHeader
        title={text("مجموعه‌های موضوعی", "Thematic collections")}
        subtitle={text("دستور، مقاله و محصول را دستی انتخاب کن؛ زمان و محل نمایش را جداگانه تنظیم کن.", "Curate recipes, articles, and products. Choose placements and their schedules.")}
        actions={
          <Button size="sm" onClick={startNew} className="gap-2 font-mono text-[11px] uppercase">
            <Plus className="size-4" aria-hidden /> {text("مجموعهٔ تازه", "New collection")}
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(15rem,0.75fr)_minmax(0,1.6fr)]">
        <Surface variant="raised" asChild className="p-3">
          <section aria-label={text("مجموعه‌های موجود", "Existing collections")}>
            <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-line pb-2">
              <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("مجموعه‌ها", "Collections")}</h2>
              <Badge variant="muted" size="xs" className="font-mono">{setup.total}</Badge>
            </div>
            {setup.playlists.length ? <>
              <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.total} onPageChange={(page) => void navigatePlaylistPage(page)} onPageSizeChange={(size) => void navigatePlaylistPage(1, size)} />
              <ul className="space-y-1.5">
                {setup.playlists.map((playlist) => {
                  const active = draft?.id === playlist.id;
                  return (
                    <li key={playlist.id}>
                      <Button
                        type="button"
                        variant={active ? "mustard" : "ghost"}
                        onClick={() => void openPlaylist(playlist)}
                        disabled={openingPlaylistId !== null}
                        aria-busy={openingPlaylistId === playlist.id}
                        aria-current={active ? "true" : undefined}
                        className="h-auto min-h-12 w-full justify-between gap-3 px-2.5 py-2 text-start shadow-none"
                      >
                        <span className="min-w-0">
                          <span dir="rtl" className="block truncate font-sans text-sm font-bold">{playlist.titleFa}</span>
                          <span className="block truncate font-mono text-[10px]">/{playlist.slug} · {playlist.itemCount} items</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {playlist.pendingReview && <Badge variant="brand" size="xs">{text("در انتظار بررسی", "Review")}</Badge>}
                          <Badge variant={playlist.published ? "success" : "muted"} size="xs">
                            {playlist.published ? text("منتشر", "Live") : text("پیش‌نویس", "Draft")}
                          </Badge>
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.total} onPageChange={(page) => void navigatePlaylistPage(page)} onPageSizeChange={(size) => void navigatePlaylistPage(1, size)} />
            </> : <AdminEmptyState message={text("مجموعه‌ای وجود ندارد.", "No collections yet.")} className="border-0 bg-transparent shadow-none" />}
          </section>
        </Surface>

        {draft ? (
          <Surface variant="raised" asChild className="space-y-4 p-4 sm:p-5">
            <section aria-label={text("ویرایش مجموعه", "Collection editor")}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
                <div>
                  <h2 className="font-mono text-sm font-bold uppercase tracking-widest">{draft.id ? text("ویرایش مجموعه", "Edit collection") : text("مجموعهٔ تازه", "New collection")}</h2>
                  <p className="mt-1 font-mono text-[10px] text-ink-soft">{draft.items.length} {text("محتوای مرتب‌شده", "ordered items")}</p>
                  {draft.pendingReview && <p className="mt-1 font-mono text-[10px] font-bold text-brand-deep">{text("پیشنهاد ادیتور — نسخهٔ منتشرشده تا زمان تأیید ادمین دست‌نخورده می‌ماند.", "Editor proposal — the live version stays unchanged until admin approval.")}</p>}
                  {!canPublish && <p className="mt-1 font-mono text-[10px] text-ink-soft">{text("این پیش‌نویس برای ادمین ارسال می‌شود؛ انتشار عمومی نیازمند تأیید اوست.", "Your draft is private until an admin approves publication.")}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {draft.id && <Button variant="outline" size="sm" onClick={() => void deletePlaylist()} disabled={busy || (!canPublish && draft.published)} className="gap-1.5 border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"><Trash2 className="size-3.5" aria-hidden />{text("حذف", "Delete")}</Button>}
                  {draft.pendingReview && canPublish && <Button variant="outline" size="sm" onClick={() => void discardProposal()} disabled={busy} className="gap-1.5">{text("رد پیشنهاد", "Discard proposal")}</Button>}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("عنوان فارسی", "Persian title")}<Input dir="rtl" value={draft.titleFa} onChange={(event) => patchDraft("titleFa", event.target.value)} maxLength={160} /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("عنوان انگلیسی", "English title")}<Input value={draft.titleEn} onChange={(event) => patchDraft("titleEn", event.target.value)} maxLength={160} /></label>
              </div>
              <label className="block space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">URL slug<Input dir="ltr" value={draft.slug} onChange={(event) => patchDraft("slug", event.target.value.toLowerCase().replace(/\s+/g, "-"))} maxLength={100} placeholder="halloween-recipes" /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("توضیح فارسی", "Persian description")}<Textarea dir="rtl" value={draft.descriptionFa ?? ""} onChange={(event) => patchDraft("descriptionFa", event.target.value)} maxLength={1200} rows={3} className="bg-cream font-body text-sm" /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("توضیح انگلیسی", "English description")}<Textarea value={draft.descriptionEn ?? ""} onChange={(event) => patchDraft("descriptionEn", event.target.value)} maxLength={1200} rows={3} className="bg-cream font-body text-sm" /></label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider">{text("نوع مجموعه", "Collection type")}</span>
                  <Select value={draft.kind} onValueChange={(value) => patchDraft("kind", value as CollectionKind)}>
                    <SelectTrigger className="bg-cream"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recipe">{text("دستورها", "Recipes")}</SelectItem>
                      <SelectItem value="article">{text("مقاله‌ها", "Articles")}</SelectItem>
                      <SelectItem value="product">{text("محصولات", "Products")}</SelectItem>
                      <SelectItem value="mixed">{text("ترکیبی", "Mixed")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider">{text("چیدمان محتوای ترکیبی", "Mixed collection layout")}</span>
                  <Select value={draft.layout} onValueChange={(value) => patchDraft("layout", value as "ordered" | "grouped")}>
                    <SelectTrigger className="bg-cream"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ordered">{text("یک فهرست با ترتیب انتخاب‌شده", "Single ordered list")}</SelectItem>
                      <SelectItem value="grouped">{text("بخش‌های جدا بر اساس نوع", "Separate sections by type")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {hasKindMismatch && <p role="alert" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-[10px] text-brand-deep">{text("نوع مجموعه با یک یا چند محتوای انتخاب‌شده سازگار نیست؛ موارد ناسازگار را حذف کن یا نوع را ترکیبی بگذار.", "The collection type does not match some selected items. Remove them or choose Mixed.")}</p>}

              <div className="grid gap-3 border-t-2 border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="space-y-2">
                  <label className="block space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("تصویر مجموعه", "Collection cover image")}<Input dir="ltr" value={draft.coverImage ?? ""} onChange={(event) => patchDraft("coverImage", event.target.value)} placeholder="/uploads/cover.webp or https://…" /></label>
                  <PickMediaButton label={text("انتخاب از رسانه‌ها", "Choose from media")} onPick={(url, altFa, altEn) => setDraft((current) => current ? { ...current, coverImage: url, coverAltFa: altFa ?? current.coverAltFa, coverAltEn: altEn ?? current.coverAltEn } : current)} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("متن جایگزین فارسی", "Persian image alt")}<Input dir="rtl" value={draft.coverAltFa ?? ""} onChange={(event) => patchDraft("coverAltFa", event.target.value)} maxLength={300} /></label>
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("متن جایگزین انگلیسی", "English image alt")}<Input value={draft.coverAltEn ?? ""} onChange={(event) => patchDraft("coverAltEn", event.target.value)} maxLength={300} /></label>
                </div>
              </div>

              <details className="rounded-base border-2 border-border p-3">
                <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-widest">SEO & social preview</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta title فارسی<Input dir="rtl" value={draft.metaTitleFa ?? ""} onChange={(event) => patchDraft("metaTitleFa", event.target.value)} maxLength={160} /></label>
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta title English<Input value={draft.metaTitleEn ?? ""} onChange={(event) => patchDraft("metaTitleEn", event.target.value)} maxLength={160} /></label>
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta description فارسی<Textarea dir="rtl" value={draft.metaDescriptionFa ?? ""} onChange={(event) => patchDraft("metaDescriptionFa", event.target.value)} maxLength={320} rows={2} className="bg-cream" /></label>
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta description English<Textarea value={draft.metaDescriptionEn ?? ""} onChange={(event) => patchDraft("metaDescriptionEn", event.target.value)} maxLength={320} rows={2} className="bg-cream" /></label>
                  <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase sm:col-span-2">Social image URL<Input dir="ltr" value={draft.socialImage ?? ""} onChange={(event) => patchDraft("socialImage", event.target.value)} maxLength={1000} /></label>
                </div>
              </details>

              <RelatedToolsChecklist
                value={draft.relatedToolIds}
                onChange={(next) => patchDraft("relatedToolIds", next)}
                compact
              />

              <section className="border-t-2 border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("محل‌های نمایش", "Placements")}</h3><p className="mt-1 text-xs text-ink-soft">{text("برای هر محل ترتیب و بازهٔ نمایش جدا تعیین کن.", "Set order and schedule independently for each placement.")}</p></div>
                  <div className="flex flex-wrap gap-2">
                    <Select value={newPlacementSlot} onValueChange={(value) => setNewPlacementSlot(value as typeof newPlacementSlot)}>
                      <SelectTrigger className="w-44 bg-cream text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="home">{text("صفحهٔ اصلی", "Home")}</SelectItem>
                        <SelectItem value="index">{text("صفحهٔ مجموعه‌ها", "Collections index")}</SelectItem>
                        <SelectItem value="recipes">{text("صفحهٔ دستورها", "Recipes")}</SelectItem>
                        <SelectItem value="log">{text("مجله (Log)", "Log / Journal")}</SelectItem>
                        <SelectItem value="shop">{text("فروشگاه (Shop)", "Shop")}</SelectItem>
                        <SelectItem value="vertical">{text("دنیای مرتبط", "Related world")}</SelectItem>
                      </SelectContent>
                    </Select>
                    {newPlacementSlot === "vertical" && (
                      <Select value={newVerticalId} onValueChange={setNewVerticalId}>
                        <SelectTrigger className="w-40 bg-cream text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {setup.verticals.map((vertical) => (
                            <SelectItem key={vertical.id} value={vertical.id}>{isFa ? vertical.nameFa : vertical.nameEn}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button type="button" variant="mustard" size="sm" onClick={addPlacement} className="gap-1.5 font-mono text-xs uppercase">
                      <Plus className="size-4" aria-hidden />{text("افزودن", "Add")}
                    </Button>
                  </div>
                </div>
                {draft.placements.length ? <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  {draft.placements.map((placement, index) => (
                    <Surface key={`${placement.slot}:${placement.verticalId ?? ""}`} variant="flat" className="space-y-3 bg-cream p-3">
                      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                        <strong className="text-sm">{placement.slot === "home" ? text("صفحهٔ اصلی", "Home page") : placement.slot === "index" ? text("صفحهٔ مجموعه‌ها", "Collections page") : placement.slot === "recipes" ? text("صفحهٔ دستورها", "Recipes page") : placement.slot === "log" ? text("مجله (Log)", "Log / Journal") : placement.slot === "shop" ? text("فروشگاه (Shop)", "Shop") : setup.verticals.find((v) => v.id === placement.verticalId)?.[isFa ? "nameFa" : "nameEn"] ?? placement.verticalId}</strong>
                        <div className="flex items-center gap-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs">
                            <Switch size="sm" checked={placement.enabled} onCheckedChange={(checked) => patchPlacement(index, { enabled: checked })} />
                            <span>{text("نمایش", "Show")}</span>
                          </label>
                          <Button type="button" variant="outline" size="icon-sm" aria-label={text("حذف محل", "Remove placement")} onClick={() => patchDraft("placements", draft.placements.filter((_, i) => i !== index))} className="border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface">
                            <X className="size-4" aria-hidden />
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className="space-y-1 text-[10px] font-bold uppercase">{text("ترتیب", "Order")}<Input type="number" min={0} value={placement.position} onChange={(event) => patchPlacement(index, { position: Math.max(0, Number(event.target.value) || 0) })} /></label>
                        <label className="space-y-1 text-[10px] font-bold uppercase">{text("شروع نمایش", "Starts at")}<Input type="datetime-local" value={placement.startsAt} onChange={(event) => patchPlacement(index, { startsAt: event.target.value })} /></label>
                        <label className="space-y-1 text-[10px] font-bold uppercase">{text("پایان نمایش", "Ends at")}<Input type="datetime-local" value={placement.endsAt} onChange={(event) => patchPlacement(index, { endsAt: event.target.value })} /></label>
                      </div>
                    </Surface>
                  ))}
                </div> : <AdminEmptyState message={text("هنوز محلی انتخاب نشده؛ صفحهٔ مستقل مجموعه همچنان پس از انتشار در دسترس خواهد بود.", "No placement selected. The standalone page remains available after publication.")} className="mt-3 p-4" />}
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-xs">
                  <Switch size="sm" checked={draft.showPageAfterEnd} onCheckedChange={(checked) => patchDraft("showPageAfterEnd", checked)} />
                  <span>{text("صفحهٔ مستقل بعد از پایان نمایش هم باقی بماند", "Keep the standalone page available after placements end")}</span>
                </label>
              </section>

              <section className="border-t-2 border-line pt-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div><h3 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("انتخاب محتوا و ترتیب", "Select and order content")}</h3><p className="mt-1 text-xs text-ink-soft">{text("جست‌وجو صفحه‌بندی‌شده است؛ تگ‌ها چیزی را خودکار اضافه نمی‌کنند.", "Search is paginated. Tags never add items automatically.")}</p></div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-ink-soft">{searchResult.total} {text("نتیجه", "matches")}</div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <Select value={kind} onValueChange={(value) => { setKind(value as ContentKind); setSearchPage(1); }}>
                    <SelectTrigger aria-label={text("نوع محتوا", "Content type")} className="bg-cream font-mono text-[10px] font-bold uppercase"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recipe">{text("دستورها", "Recipes")}</SelectItem>
                      <SelectItem value="article">{text("مقاله‌ها", "Articles")}</SelectItem>
                      <SelectItem value="product">{text("محصولات", "Products")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <label className="relative block"><Search className="absolute start-3 top-3 size-4 text-ink-soft" aria-hidden /><Input value={contentQuery} onChange={(event) => { setContentQuery(event.target.value); setSearchPage(1); }} placeholder={text("جست‌وجوی عنوان یا نشانی…", "Search by title or URL…")} className="ps-9" /></label>
                </div>
                {draftItems.length > 0 && <ol className="mt-3 space-y-2">
                  {draftItems.map((item, index) => {
                    const Icon = iconFor(item.type);
                    return (
                      <li key={`${item.type}:${item.contentId}`}>
                        <Surface variant="flat" className="bg-cream p-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span dir="ltr" className="w-7 shrink-0 font-mono text-[10px] font-bold text-ink-soft">{String(index + 1).padStart(2, "0")}</span><Icon className="size-4 shrink-0 text-[var(--vertical-primary)]" aria-hidden />
                            <span className="min-w-0 flex-1"><span dir="rtl" className="block truncate text-sm font-semibold">{item.choice?.titleFa ?? text("محتوا حذف یا پیدا نشد", "Missing or deleted content")}</span><span className="block truncate font-mono text-[9px] text-ink-soft">{item.type.toUpperCase()} · {item.choice?.titleEn ?? item.contentId} {!item.choice?.public && <span className="text-brand-deep">· {item.choice?.missing ? text("محتوا حذف شده", "content deleted") : text("دیگر عمومی نیست", "no longer public")}</span>}{item.type === "product" && item.choice?.inStock === false && <span className="text-brand-deep">· {text("ناموجود", "out of stock")}</span>}</span></span>
                            <div className="flex shrink-0 items-center gap-1">
                              <Button type="button" variant="outline" size="icon-sm" onClick={() => moveItem(index, -1)} disabled={index === 0} aria-label={`Move item ${index + 1} up`}><ArrowUp className="size-3.5" aria-hidden /></Button>
                              <Button type="button" variant="outline" size="icon-sm" onClick={() => moveItem(index, 1)} disabled={index === draftItems.length - 1} aria-label={`Move item ${index + 1} down`}><ArrowDown className="size-3.5" aria-hidden /></Button>
                              <Button type="button" variant="outline" size="icon-sm" onClick={() => patchDraft("items", draft.items.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove item ${index + 1}`} className="border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"><Trash2 className="size-3.5" aria-hidden /></Button>
                            </div>
                          </div>
                          <details className="mt-2 border-t border-line pt-2" open={Boolean(item.badgeFa || item.badgeEn || item.noteFa || item.noteEn)}>
                            <summary className="cursor-pointer font-mono text-[10px] font-bold text-ink-soft">
                              {text("نشان و یادداشت سردبیری (اختیاری)", "Editorial badge & note (optional)")}
                            </summary>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <Input dir="rtl" value={item.badgeFa} onChange={(e) => patchItem(index, { badgeFa: e.target.value })} maxLength={40} placeholder={text("نشان کوتاه فارسی (مثلاً: سریع‌ترین)", "Badge FA")} />
                              <Input dir="ltr" value={item.badgeEn} onChange={(e) => patchItem(index, { badgeEn: e.target.value })} maxLength={40} placeholder="Badge EN (e.g. Quickest)" />
                              <Textarea dir="rtl" rows={2} value={item.noteFa} onChange={(e) => patchItem(index, { noteFa: e.target.value })} maxLength={400} placeholder={text("یادداشت کوتاه فارسی درباره علت انتخاب این مورد…", "Editorial note FA…")} className="bg-surface text-xs" />
                              <Textarea dir="ltr" rows={2} value={item.noteEn} onChange={(e) => patchItem(index, { noteEn: e.target.value })} maxLength={400} placeholder="Editorial note EN…" className="bg-surface text-xs" />
                            </div>
                          </details>
                        </Surface>
                      </li>
                    );
                  })}
                </ol>}
                {searchBusy ? <p className="py-4 text-center font-mono text-xs text-ink-soft">{text("در حال جست‌وجو…", "Searching…")}</p> : compatibleSearchItems.length ? <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto rounded-base border-2 border-border p-1">
                  {compatibleSearchItems.map((item) => (
                    <li key={`${item.type}:${item.id}`}>
                      <Button type="button" variant="ghost" onClick={() => addItem(item)} className="h-auto min-h-11 w-full justify-start gap-2 px-2 py-1.5 text-start shadow-none">
                        <Plus className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span dir="rtl" className="block truncate font-sans text-sm font-medium">{item.titleFa}</span>
                          <span className="block truncate font-mono text-[9px] text-ink-soft">{labelFor(item.type, isFa)} · {item.titleEn} {!item.public && <span className="text-brand-deep">· {text("پیش‌نویس/تأییدنشده", "draft/unapproved")}</span>}{item.type === "product" && item.inStock === false && <span className="text-brand-deep">· {text("ناموجود", "out of stock")}</span>}</span>
                        </span>
                      </Button>
                    </li>
                  ))}
                </ul> : <p className="py-4 text-center font-mono text-xs text-ink-soft">{text("محتوایی پیدا نشد.", "No matching content.")}</p>}
                {searchResult.pages > 1 && <div className="mt-2 flex items-center justify-end gap-2"><Button type="button" variant="outline" size="xs" disabled={searchPage <= 1} onClick={() => setSearchPage((value) => value - 1)}>{text("قبلی", "Previous")}</Button><span className="font-mono text-[10px]">{searchPage} / {searchResult.pages}</span><Button type="button" variant="outline" size="xs" disabled={searchPage >= searchResult.pages} onClick={() => setSearchPage((value) => value + 1)}>{text("بعدی", "Next")}</Button></div>}
              </section>

              {canPublish && (
                <label className="flex cursor-pointer items-center gap-2.5 border-t-2 border-line pt-4 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <Switch checked={draft.published} onCheckedChange={(checked) => patchDraft("published", checked)} />
                  <span>{text("انتشار عمومی", "Publish publicly")}</span>
                </label>
              )}
              {canPublish && cannotPublish && <p role="alert" className="font-mono text-[10px] text-brand-deep">{hasKindMismatch ? text("نوع مجموعه و نوع محتواها هماهنگ نیست.", "Collection kind and item types do not match.") : draft.items.length === 0 ? text("برای انتشار دست‌کم یک محتوا اضافه کن.", "Add at least one item to publish.") : text("محتوای منتشرنشده، تأییدنشده یا حذف‌شده را نمی‌توان منتشر کرد.", "Unpublished, unapproved, or missing content cannot be published.")}</p>}
              {hasMissingItems && <p role="alert" className="font-mono text-[10px] text-brand-deep">{text("محتوای حذف‌شده را از مجموعه بردار؛ بقیهٔ مجموعه حفظ شده است.", "Remove deleted content from this collection. The rest of the collection is preserved.")}</p>}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
                <Button type="button" variant="outline" size="sm" onClick={() => setPreviewOpen(true)} className="gap-2 font-mono text-xs"><Eye className="size-4" aria-hidden />{text("پیش‌نمایش پیش‌نویس", "Preview draft")}</Button>
                <Button size="sm" variant="success" onClick={() => void savePlaylist()} disabled={busy || Boolean(cannotPublish) || hasMissingItems} className="gap-2 font-mono text-[10px] uppercase"><Save className="size-4" aria-hidden />{busy ? text("در حال ذخیره…", "Saving…") : canPublish && draft.pendingReview ? text("بررسی و ذخیره", "Approve and save") : canPublish ? text("ذخیرهٔ مجموعه", "Save collection") : text("ذخیرهٔ پیش‌نویس", "Save draft")}</Button>
              </div>
            </section>
          </Surface>
        ) : (
          <AdminEmptyState
            icon={<ListVideo className="mx-auto size-8 text-ink-soft" aria-hidden />}
            message={text("یک مجموعه را برای ویرایش انتخاب کن یا مجموعهٔ تازه بساز.", "Choose a collection to edit or create a new one.")}
            className="flex min-h-64 flex-col items-center justify-center"
          />
        )}
      </div>

      <Dialog open={previewOpen && Boolean(draft)} onOpenChange={setPreviewOpen}>
        <DialogContent className="surface-raised max-w-4xl max-h-[85vh] overflow-y-auto" aria-label={text("پیش‌نمایش مجموعه", "Collection preview")}>
          {draft && (
            <>
              <DialogHeader>
                <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-brand-deep">{text("پیش‌نمایش خصوصی", "Private preview")}</p>
                <DialogTitle dir={isFa ? "rtl" : "ltr"} className="font-display text-2xl font-bold">
                  {(isFa ? draft.titleFa : draft.titleEn) || text("بدون عنوان", "Untitled")}
                </DialogTitle>
              </DialogHeader>
              {draft.coverImage && <img src={draft.coverImage} alt={(isFa ? draft.coverAltFa || draft.titleFa : draft.coverAltEn || draft.titleEn) || ""} className="mb-4 max-h-64 w-full rounded-base border-2 border-border object-cover" />}
              <p dir={isFa ? "rtl" : "ltr"} className="leading-8 text-ink-soft">{isFa ? draft.descriptionFa : draft.descriptionEn}</p>
              <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                {draft.items.map((item, index) => {
                  const previewBadge = isFa ? item.badgeFa : item.badgeEn;
                  const previewNote = isFa ? item.noteFa : item.noteEn;
                  return (
                    <li key={`${item.type}:${item.contentId}`} className="rounded-base border-2 border-border p-2.5">
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-mono text-xs">{String(index + 1).padStart(2, "0")}</span>
                        <span dir={isFa ? "rtl" : "ltr"} className="font-semibold">{(isFa ? item.choice?.titleFa : item.choice?.titleEn) || text("محتوای ناموجود", "Missing content")}</span>
                        {previewBadge && <Badge variant="mustard" size="xs" className="ms-1 font-sans">{previewBadge}</Badge>}
                        <Badge variant="muted" size="xs" className="ms-auto font-mono">{labelFor(item.type, isFa)}</Badge>
                      </div>
                      {previewNote && <p dir={isFa ? "rtl" : "ltr"} className="mt-1.5 text-xs leading-6 text-ink-soft">{previewNote}</p>}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
