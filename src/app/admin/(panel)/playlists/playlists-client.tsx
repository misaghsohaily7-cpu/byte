"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookOpenText, ChefHat, ListVideo, Package, Plus, Save, Search, Trash2, Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PickMediaButton } from "@/components/admin/media-picker";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/context/language-context";
import type { AdminPlaylist, AdminPlaylistListItem, AdminPlaylistPlacement, AdminPlaylistSetup, PlaylistContentChoice } from "@/lib/repositories/playlists";
import type { PlaylistWriteInput } from "@/lib/playlists";
import { AdminListPagination } from "@/components/admin/admin-list-pagination";

type ContentKind = "recipe" | "article" | "product";
type CollectionKind = "recipe" | "article" | "product" | "mixed";
type EntryDraft = { type: ContentKind; contentId: string; choice: PlaylistContentChoice | null };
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
  socialImage: "", showPageAfterEnd: true, published: false, placements: [], items: [],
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
  const entries = source?.items ?? playlist.items.map(({ type, id }) => ({ type, contentId: id }));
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
    socialImage: base.socialImage ?? "", showPageAfterEnd: base.showPageAfterEnd,
    published: playlist.published,
    placements: placements.map((placement) => ({ ...placement, verticalId: placement.verticalId ?? null, startsAt: dtLocal(placement.startsAt), endsAt: dtLocal(placement.endsAt) })),
    items: entries.map((item) => ({
      type: item.type,
      contentId: item.contentId,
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
  const [newPlacementSlot, setNewPlacementSlot] = useState<"home" | "index" | "vertical">("home");
  const [newVerticalId, setNewVerticalId] = useState(initial.verticals[0]?.id ?? "");

  const safePlaylistPage = setup.page;
  const draftItems = draft?.items ?? [];
  const isEditing = Boolean(draft);
  const hasUnpublishedItems = draftItems.some((item) => !item.choice?.public);
  const hasMissingItems = draftItems.some((item) => item.choice?.missing);
  const hasKindMismatch = Boolean(draft && draft.kind !== "mixed" && draftItems.some((item) => item.type !== draft.kind));
  const cannotPublish = canPublish && Boolean(draft?.published && (draftItems.length === 0 || hasUnpublishedItems || hasKindMismatch));
  const compatibleSearchItems = useMemo(() => searchResult.items.filter((item) =>
    !draft?.items.some((entry) => entry.type === item.type && entry.contentId === item.id) &&
    (!draft || draft.kind === "mixed" || draft.kind === item.type),
  ), [draft?.items, draft?.kind, searchResult.items]);

  useEffect(() => {
    if (!isEditing) return;
    const timer = window.setTimeout(async () => {
      setSearchBusy(true);
      try {
        const params = new URLSearchParams({ type: kind, q: contentQuery, page: String(searchPage), pageSize: "20" });
        const response = await fetch(`/api/admin/playlists/search?${params}`, { cache: "no-store" });
        if (!response.ok) throw new Error("search_failed");
        const result = await response.json() as { items: PlaylistContentChoice[]; pages: number; total: number };
        setSearchResult(result);
      } catch {
        setSearchResult({ items: [], pages: 0, total: 0 });
      } finally {
        setSearchBusy(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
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
    patchDraft("items", [...draft.items, { type: item.type, contentId: item.id, choice: item }]);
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
        socialImage: draft.socialImage || null, showPageAfterEnd: draft.showPageAfterEnd,
        published: canPublish ? draft.published : false,
        items: draft.items.map(({ type, contentId }) => ({ type, contentId })),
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
    <div className="space-y-5" dir="ltr">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">{text("مجموعه‌های موضوعی", "Thematic collections")}</h1>
          <p className="mt-1 max-w-3xl font-mono text-[11px] text-ink-soft">{text("دستور، مقاله و محصول را دستی انتخاب کن؛ زمان و محل نمایش را جداگانه تنظیم کن.", "Curate recipes, articles, and products. Choose placements and their schedules.")}</p>
        </div>
        <Button onClick={startNew} className="gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase text-surface shadow-hard-sm hover:bg-brand-deep">
          <Plus className="size-4" aria-hidden /> {text("مجموعهٔ تازه", "New collection")}
        </Button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(15rem,0.75fr)_minmax(0,1.6fr)]">
        <section className="surface-raised-sm p-3" aria-label={text("مجموعه‌های موجود", "Existing collections")}>
          <div className="mb-2 flex items-center justify-between gap-2 border-b-2 border-line pb-2">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("مجموعه‌ها", "Collections")}</h2>
            <span className="font-mono text-[10px] text-ink-soft">{setup.total}</span>
          </div>
          {setup.playlists.length ? <>
            <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.total} onPageChange={(page) => void navigatePlaylistPage(page)} onPageSizeChange={(size) => void navigatePlaylistPage(1, size)} />
            <ul className="space-y-1">
              {setup.playlists.map((playlist) => (
                <li key={playlist.id}>
                  <button type="button" onClick={() => void openPlaylist(playlist)} disabled={openingPlaylistId !== null} aria-busy={openingPlaylistId === playlist.id} aria-current={draft?.id === playlist.id ? "true" : undefined} className="flex min-h-12 w-full items-center justify-between gap-3 border-2 border-transparent px-2.5 text-start hover:border-line hover:bg-cream disabled:cursor-wait disabled:opacity-70 aria-[current=true]:border-ink aria-[current=true]:bg-mustard aria-[current=true]:text-ink-on-accent">
                    <span className="min-w-0">
                      <span dir="rtl" className="block truncate text-sm font-bold">{playlist.titleFa}</span>
                      <span className="block truncate font-mono text-[10px]">/{playlist.slug} · {playlist.itemCount} items</span>
                    </span>
                    <span className="shrink-0 text-end font-mono text-[9px] font-bold uppercase">
                      {playlist.pendingReview && <span className="block text-brand-deep">{text("در انتظار بررسی", "Review")}</span>}
                      {playlist.published ? text("منتشر", "Live") : text("پیش‌نویس", "Draft")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <AdminListPagination page={safePlaylistPage} pageSize={playlistPageSize} total={setup.total} onPageChange={(page) => void navigatePlaylistPage(page)} onPageSizeChange={(size) => void navigatePlaylistPage(1, size)} />
          </> : <p className="py-7 text-center font-mono text-xs text-ink-soft">{text("مجموعه‌ای وجود ندارد.", "No collections yet.")}</p>}
        </section>

        {draft ? (
          <section className="surface-raised-sm space-y-4 p-4 sm:p-5" aria-label={text("ویرایش مجموعه", "Collection editor")}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
              <div>
                <h2 className="font-mono text-sm font-bold uppercase tracking-widest">{draft.id ? text("ویرایش مجموعه", "Edit collection") : text("مجموعهٔ تازه", "New collection")}</h2>
                <p className="mt-1 font-mono text-[10px] text-ink-soft">{draft.items.length} {text("محتوای مرتب‌شده", "ordered items")}</p>
                {draft.pendingReview && <p className="mt-1 font-mono text-[10px] font-bold text-brand-deep">{text("پیشنهاد ادیتور — نسخهٔ منتشرشده تا زمان تأیید ادمین دست‌نخورده می‌ماند.", "Editor proposal — the live version stays unchanged until admin approval.")}</p>}
                {!canPublish && <p className="mt-1 font-mono text-[10px] text-ink-soft">{text("این پیش‌نویس برای ادمین ارسال می‌شود؛ انتشار عمومی نیازمند تأیید اوست.", "Your draft is private until an admin approves publication.")}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {draft.id && <Button variant="outline" onClick={() => void deletePlaylist()} disabled={busy || (!canPublish && draft.published)} className="gap-1.5 border-2 border-brand-deep text-brand-deep"><Trash2 className="size-3.5" aria-hidden />{text("حذف", "Delete")}</Button>}
                {draft.pendingReview && canPublish && <Button variant="outline" onClick={() => void discardProposal()} disabled={busy} className="gap-1.5 border-2 border-ink">{text("رد پیشنهاد", "Discard proposal")}</Button>}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("عنوان فارسی", "Persian title")}<Input dir="rtl" value={draft.titleFa} onChange={(event) => patchDraft("titleFa", event.target.value)} maxLength={160} /></label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("عنوان انگلیسی", "English title")}<Input value={draft.titleEn} onChange={(event) => patchDraft("titleEn", event.target.value)} maxLength={160} /></label>
            </div>
            <label className="block space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">URL slug<Input dir="ltr" value={draft.slug} onChange={(event) => patchDraft("slug", event.target.value.toLowerCase().replace(/\s+/g, "-"))} maxLength={100} placeholder="halloween-recipes" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("توضیح فارسی", "Persian description")}<textarea dir="rtl" value={draft.descriptionFa ?? ""} onChange={(event) => patchDraft("descriptionFa", event.target.value)} maxLength={1200} rows={3} className="w-full border-2 border-ink bg-cream px-3 py-2 font-body text-sm text-ink shadow-hard-sm" /></label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("توضیح انگلیسی", "English description")}<textarea value={draft.descriptionEn ?? ""} onChange={(event) => patchDraft("descriptionEn", event.target.value)} maxLength={1200} rows={3} className="w-full border-2 border-ink bg-cream px-3 py-2 font-body text-sm text-ink shadow-hard-sm" /></label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("نوع مجموعه", "Collection type")}<select value={draft.kind} onChange={(event) => patchDraft("kind", event.target.value as CollectionKind)} className="h-11 w-full border-2 border-ink bg-cream px-3 shadow-hard-sm"><option value="recipe">{text("دستورها", "Recipes")}</option><option value="article">{text("مقاله‌ها", "Articles")}</option><option value="product">{text("محصولات", "Products")}</option><option value="mixed">{text("ترکیبی", "Mixed")}</option></select></label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">{text("چیدمان محتوای ترکیبی", "Mixed collection layout")}<select value={draft.layout} onChange={(event) => patchDraft("layout", event.target.value as "ordered" | "grouped")} className="h-11 w-full border-2 border-ink bg-cream px-3 shadow-hard-sm"><option value="ordered">{text("یک فهرست با ترتیب انتخاب‌شده", "Single ordered list")}</option><option value="grouped">{text("بخش‌های جدا بر اساس نوع", "Separate sections by type")}</option></select></label>
            </div>
            {hasKindMismatch && <p role="alert" className="border-2 border-brand-deep p-2 font-mono text-[10px] text-brand-deep">{text("نوع مجموعه با یک یا چند محتوای انتخاب‌شده سازگار نیست؛ موارد ناسازگار را حذف کن یا نوع را ترکیبی بگذار.", "The collection type does not match some selected items. Remove them or choose Mixed.")}</p>}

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

            <details className="border-2 border-line p-3">
              <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-widest">SEO & social preview</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta title فارسی<Input dir="rtl" value={draft.metaTitleFa ?? ""} onChange={(event) => patchDraft("metaTitleFa", event.target.value)} maxLength={160} /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta title English<Input value={draft.metaTitleEn ?? ""} onChange={(event) => patchDraft("metaTitleEn", event.target.value)} maxLength={160} /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta description فارسی<textarea dir="rtl" value={draft.metaDescriptionFa ?? ""} onChange={(event) => patchDraft("metaDescriptionFa", event.target.value)} maxLength={320} rows={2} className="w-full border-2 border-ink bg-cream p-2" /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase">Meta description English<textarea value={draft.metaDescriptionEn ?? ""} onChange={(event) => patchDraft("metaDescriptionEn", event.target.value)} maxLength={320} rows={2} className="w-full border-2 border-ink bg-cream p-2" /></label>
                <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase sm:col-span-2">Social image URL<Input dir="ltr" value={draft.socialImage ?? ""} onChange={(event) => patchDraft("socialImage", event.target.value)} maxLength={1000} /></label>
              </div>
            </details>

            <section className="border-t-2 border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("محل‌های نمایش", "Placements")}</h3><p className="mt-1 text-xs text-ink-soft">{text("برای هر محل ترتیب و بازهٔ نمایش جدا تعیین کن.", "Set order and schedule independently for each placement.")}</p></div>
                <div className="flex flex-wrap gap-2">
                  <select value={newPlacementSlot} onChange={(event) => setNewPlacementSlot(event.target.value as typeof newPlacementSlot)} className="h-10 border-2 border-ink bg-cream px-2 text-xs shadow-hard-sm"><option value="home">{text("صفحهٔ اصلی", "Home")}</option><option value="index">{text("صفحهٔ مجموعه‌ها", "Collections index")}</option><option value="vertical">{text("دنیای مرتبط", "Related world")}</option></select>
                  {newPlacementSlot === "vertical" && <select value={newVerticalId} onChange={(event) => setNewVerticalId(event.target.value)} className="h-10 border-2 border-ink bg-cream px-2 text-xs shadow-hard-sm">{setup.verticals.map((vertical) => <option key={vertical.id} value={vertical.id}>{isFa ? vertical.nameFa : vertical.nameEn}</option>)}</select>}
                  <Button type="button" onClick={addPlacement} className="h-10 gap-1.5 border-2 border-ink bg-mustard px-3 text-xs font-bold text-ink-on-accent shadow-hard-sm"><Plus className="size-4" aria-hidden />{text("افزودن", "Add")}</Button>
                </div>
              </div>
              {draft.placements.length ? <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {draft.placements.map((placement, index) => <div key={`${placement.slot}:${placement.verticalId ?? ""}`} className="space-y-3 border-2 border-line bg-cream p-3">
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                    <strong className="text-sm">{placement.slot === "home" ? text("صفحهٔ اصلی", "Home page") : placement.slot === "index" ? text("صفحهٔ مجموعه‌ها", "Collections page") : setup.verticals.find((v) => v.id === placement.verticalId)?.[isFa ? "nameFa" : "nameEn"] ?? placement.verticalId}</strong>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={placement.enabled} onChange={(event) => patchPlacement(index, { enabled: event.target.checked })} />{text("نمایش", "Show")}</label>
                      <Button type="button" variant="outline" size="icon" aria-label={text("حذف محل", "Remove placement")} onClick={() => patchDraft("placements", draft.placements.filter((_, i) => i !== index))} className="size-9 border-2 border-brand-deep text-brand-deep"><X className="size-4" aria-hidden /></Button>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="space-y-1 text-[10px] font-bold uppercase">{text("ترتیب", "Order")}<Input type="number" min={0} value={placement.position} onChange={(event) => patchPlacement(index, { position: Math.max(0, Number(event.target.value) || 0) })} /></label>
                    <label className="space-y-1 text-[10px] font-bold uppercase">{text("شروع نمایش", "Starts at")}<Input type="datetime-local" value={placement.startsAt} onChange={(event) => patchPlacement(index, { startsAt: event.target.value })} /></label>
                    <label className="space-y-1 text-[10px] font-bold uppercase">{text("پایان نمایش", "Ends at")}<Input type="datetime-local" value={placement.endsAt} onChange={(event) => patchPlacement(index, { endsAt: event.target.value })} /></label>
                  </div>
                </div>)}
              </div> : <p className="mt-3 border-2 border-dashed border-line p-4 text-center text-xs text-ink-soft">{text("هنوز محلی انتخاب نشده؛ صفحهٔ مستقل مجموعه همچنان پس از انتشار در دسترس خواهد بود.", "No placement selected. The standalone page remains available after publication.")}</p>}
              <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.showPageAfterEnd} onChange={(event) => patchDraft("showPageAfterEnd", event.target.checked)} />{text("صفحهٔ مستقل بعد از پایان نمایش هم باقی بماند", "Keep the standalone page available after placements end")}</label>
            </section>

            <section className="border-t-2 border-line pt-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h3 className="font-mono text-[10px] font-bold uppercase tracking-widest">{text("انتخاب محتوا و ترتیب", "Select and order content")}</h3><p className="mt-1 text-xs text-ink-soft">{text("جست‌وجو صفحه‌بندی‌شده است؛ تگ‌ها چیزی را خودکار اضافه نمی‌کنند.", "Search is paginated. Tags never add items automatically.")}</p></div>
                <div className="flex items-center gap-2 font-mono text-[10px] text-ink-soft">{searchResult.total} {text("نتیجه", "matches")}</div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <select aria-label={text("نوع محتوا", "Content type")} value={kind} onChange={(event) => { setKind(event.target.value as ContentKind); setSearchPage(1); }} className="h-11 min-w-0 border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
                  <option value="recipe">{text("دستورها", "Recipes")}</option><option value="article">{text("مقاله‌ها", "Articles")}</option><option value="product">{text("محصولات", "Products")}</option>
                </select>
                <label className="relative block"><Search className="absolute start-3 top-3.5 size-4 text-ink-soft" aria-hidden /><Input value={contentQuery} onChange={(event) => { setContentQuery(event.target.value); setSearchPage(1); }} placeholder={text("جست‌وجوی عنوان یا نشانی…", "Search by title or URL…")} className="ps-9" /></label>
              </div>
              {draftItems.length > 0 && <ol className="mt-3 space-y-2">
                {draftItems.map((item, index) => {
                  const Icon = iconFor(item.type);
                  return <li key={`${item.type}:${item.contentId}`} className="flex min-w-0 items-center gap-2 border-2 border-line bg-cream p-2">
                    <span dir="ltr" className="w-7 shrink-0 font-mono text-[10px] font-bold text-ink-soft">{String(index + 1).padStart(2, "0")}</span><Icon className="size-4 shrink-0 text-[var(--vertical-primary)]" aria-hidden />
                    <span className="min-w-0 flex-1"><span dir="rtl" className="block truncate text-sm font-semibold">{item.choice?.titleFa ?? text("محتوا حذف یا پیدا نشد", "Missing or deleted content")}</span><span className="block truncate font-mono text-[9px] text-ink-soft">{item.type.toUpperCase()} · {item.choice?.titleEn ?? item.contentId} {!item.choice?.public && <span className="text-brand-deep">· {item.choice?.missing ? text("محتوا حذف شده", "content deleted") : text("دیگر عمومی نیست", "no longer public")}</span>}{item.type === "product" && item.choice?.inStock === false && <span className="text-brand-deep">· {text("ناموجود", "out of stock")}</span>}</span></span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button type="button" variant="outline" size="icon" onClick={() => moveItem(index, -1)} disabled={index === 0} aria-label={`Move item ${index + 1} up`} className="size-10 min-h-10 border-2 border-ink"><ArrowUp className="size-3.5" aria-hidden /></Button>
                      <Button type="button" variant="outline" size="icon" onClick={() => moveItem(index, 1)} disabled={index === draftItems.length - 1} aria-label={`Move item ${index + 1} down`} className="size-10 min-h-10 border-2 border-ink"><ArrowDown className="size-3.5" aria-hidden /></Button>
                      <Button type="button" variant="outline" size="icon" onClick={() => patchDraft("items", draft.items.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove item ${index + 1}`} className="size-10 min-h-10 border-2 border-brand-deep text-brand-deep"><Trash2 className="size-3.5" aria-hidden /></Button>
                    </div>
                  </li>;
                })}
              </ol>}
              {searchBusy ? <p className="py-4 text-center font-mono text-xs text-ink-soft">{text("در حال جست‌وجو…", "Searching…")}</p> : compatibleSearchItems.length ? <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto border-2 border-line p-1">
                {compatibleSearchItems.map((item) => <li key={`${item.type}:${item.id}`}><button type="button" onClick={() => addItem(item)} className="flex min-h-11 w-full items-center gap-2 px-2 text-start hover:bg-surface-dim"><Plus className="size-4 shrink-0" aria-hidden /><span className="min-w-0 flex-1"><span dir="rtl" className="block truncate text-sm">{item.titleFa}</span><span className="block truncate font-mono text-[9px] text-ink-soft">{labelFor(item.type, isFa)} · {item.titleEn} {!item.public && <span className="text-brand-deep">· {text("پیش‌نویس/تأییدنشده", "draft/unapproved")}</span>}{item.type === "product" && item.inStock === false && <span className="text-brand-deep">· {text("ناموجود", "out of stock")}</span>}</span></span></button></li>)}
              </ul> : <p className="py-4 text-center font-mono text-xs text-ink-soft">{text("محتوایی پیدا نشد.", "No matching content.")}</p>}
              {searchResult.pages > 1 && <div className="mt-2 flex items-center justify-end gap-2"><Button type="button" variant="outline" disabled={searchPage <= 1} onClick={() => setSearchPage((value) => value - 1)} className="h-9 border-2 border-ink">{text("قبلی", "Previous")}</Button><span className="font-mono text-[10px]">{searchPage} / {searchResult.pages}</span><Button type="button" variant="outline" disabled={searchPage >= searchResult.pages} onClick={() => setSearchPage((value) => value + 1)} className="h-9 border-2 border-ink">{text("بعدی", "Next")}</Button></div>}
            </section>

            {canPublish && <label className="flex items-center gap-2 border-t-2 border-line pt-4 font-mono text-[10px] font-bold uppercase tracking-wider"><input type="checkbox" checked={draft.published} onChange={(event) => patchDraft("published", event.target.checked)} className="size-4 accent-leaf-deep" />{text("انتشار عمومی", "Publish publicly")}</label>}
            {canPublish && cannotPublish && <p role="alert" className="font-mono text-[10px] text-brand-deep">{hasKindMismatch ? text("نوع مجموعه و نوع محتواها هماهنگ نیست.", "Collection kind and item types do not match.") : draft.items.length === 0 ? text("برای انتشار دست‌کم یک محتوا اضافه کن.", "Add at least one item to publish.") : text("محتوای منتشرنشده، تأییدنشده یا حذف‌شده را نمی‌توان منتشر کرد.", "Unpublished, unapproved, or missing content cannot be published.")}</p>}
            {hasMissingItems && <p role="alert" className="font-mono text-[10px] text-brand-deep">{text("محتوای حذف‌شده را از مجموعه بردار؛ بقیهٔ مجموعه حفظ شده است.", "Remove deleted content from this collection. The rest of the collection is preserved.")}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
              <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)} className="gap-2 border-2 border-ink"><Eye className="size-4" aria-hidden />{text("پیش‌نمایش پیش‌نویس", "Preview draft")}</Button>
              <Button onClick={() => void savePlaylist()} disabled={busy || Boolean(cannotPublish) || hasMissingItems} className="gap-2 border-2 border-ink bg-leaf-deep font-mono text-[10px] font-bold uppercase text-surface shadow-hard-sm hover:bg-leaf-deep"><Save className="size-4" aria-hidden />{busy ? text("در حال ذخیره…", "Saving…") : canPublish && draft.pendingReview ? text("بررسی و ذخیره", "Approve and save") : canPublish ? text("ذخیرهٔ مجموعه", "Save collection") : text("ذخیرهٔ پیش‌نویس", "Save draft")}</Button>
            </div>
          </section>
        ) : <div className="flex min-h-64 flex-col items-center justify-center gap-3 border-2 border-dashed border-line p-8 text-center"><ListVideo className="size-8 text-ink-soft" aria-hidden /><p className="max-w-[45ch] font-mono text-xs leading-6 text-ink-soft">{text("یک مجموعه را برای ویرایش انتخاب کن یا مجموعهٔ تازه بساز.", "Choose a collection to edit or create a new one.")}</p></div>}
      </div>

      {previewOpen && draft && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label={text("پیش‌نمایش مجموعه", "Collection preview")}>
        <section className="my-auto w-full max-w-4xl border-2 border-ink bg-surface p-4 shadow-hard-xl sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3 border-b-2 border-line pb-3"><div><p className="font-mono text-[9px] font-bold uppercase tracking-widest text-brand-deep">{text("پیش‌نمایش خصوصی", "Private preview")}</p><h2 dir={isFa ? "rtl" : "ltr"} className="mt-1 font-display text-2xl font-bold">{(isFa ? draft.titleFa : draft.titleEn) || text("بدون عنوان", "Untitled")}</h2></div><Button variant="outline" size="icon" onClick={() => setPreviewOpen(false)} aria-label={text("بستن", "Close")} className="size-10 border-2 border-ink"><X className="size-4" aria-hidden /></Button></div>
          {draft.coverImage && <img src={draft.coverImage} alt={(isFa ? draft.coverAltFa || draft.titleFa : draft.coverAltEn || draft.titleEn) || ""} className="mb-4 max-h-64 w-full border-2 border-ink object-cover" />}
          <p dir={isFa ? "rtl" : "ltr"} className="leading-8 text-ink-soft">{isFa ? draft.descriptionFa : draft.descriptionEn}</p>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2">
            {draft.items.map((item, index) => <li key={`${item.type}:${item.contentId}`} className="flex items-center gap-2 border-2 border-line p-2"><span dir="ltr" className="font-mono text-xs">{String(index + 1).padStart(2, "0")}</span><span dir={isFa ? "rtl" : "ltr"} className="font-semibold">{(isFa ? item.choice?.titleFa : item.choice?.titleEn) || text("محتوای ناموجود", "Missing content")}</span><span className="ms-auto font-mono text-[9px] text-ink-soft">{labelFor(item.type, isFa)}</span></li>)}
          </ol>
        </section>
      </div>}
    </div>
  );
}
