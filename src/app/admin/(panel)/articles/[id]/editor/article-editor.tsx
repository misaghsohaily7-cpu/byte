"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Globe, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { PickMediaButton } from "@/components/admin/media-picker";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";
import type { AdminArticleFull } from "@/lib/repositories/articles";
import type { ArticleBlock } from "@/data/types";

/**
 * ArticleEditor (R4b-2) — single-page editor: identity, excerpt, BODY
 * PARAGRAPH BLOCKS (extensible model: {type:"paragraph"} today, image
 * blocks in R4c serialize into the same list), cover, world, publish date,
 * tags (create-on-type), related recipes — with BIDIRECTIONAL link sync
 * handled server-side — and SEO with live Google preview.
 * Autosave 15s (same contract as recipes; no separate dirty classes).
 */

type RegistryBundle = {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  tags: { id: string; slug: string; nameFa: string; nameEn: string }[];
  recipesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
};



const TABS = ["CONTENT", "LINKS", "SEO"] as const;
type Tab = (typeof TABS)[number];

export function ArticleEditor({ initial }: { initial: AdminArticleFull }) {
  const router = useRouter();
  const { toast } = useToast();

  const [base, setBase] = useState({
    titleFa: initial.titleFa,
    titleEn: initial.titleEn,
    slug: initial.slug,
    excerptFa: initial.excerptFa,
    excerptEn: initial.excerptEn,
    cover: initial.cover,
    verticalId: initial.verticalId,
    publishDate: initial.publishDate.slice(0, 10),
    isPro: initial.isPro,
    accessLevel: initial.accessLevel ?? (initial.isPro ? "club" : "public"),
    isSample: initial.isSample,
    tagSlugs: initial.tagSlugs,
    relatedRecipeIds: initial.relatedRecipeIds,
    relatedToolIds: initial.relatedToolIds ?? [],
  });
  const [blocksFa, setBlocksFa] = useState<ArticleBlock[]>(initial.bodyFa);
  const [blocksEn, setBlocksEn] = useState<ArticleBlock[]>(initial.bodyEn);
  const [seo, setSeo] = useState({
    metaTitleFa: initial.metaTitleFa ?? "",
    metaTitleEn: initial.metaTitleEn ?? "",
    metaDescriptionFa: initial.metaDescriptionFa ?? "",
    metaDescriptionEn: initial.metaDescriptionEn ?? "",
  });
  const [pub, setPub] = useState({
    published: initial.published,
    statusFa: initial.statusFa,
    statusEn: initial.statusEn,
  });
  const [tab, setTab] = useState<Tab>("CONTENT");
  const [registries, setRegistries] = useState<RegistryBundle | null>(null);
  const [autosaveDirty, setAutosaveDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [lang, setLang] = useState<"fa" | "en">("fa");

  const snapshot = useMemo(
    () => JSON.stringify({ base, blocksFa, blocksEn, seo }),
    [base, blocksFa, blocksEn, seo],
  );
  const cleanRef = useRef(snapshot);
  useEffect(() => setAutosaveDirty(snapshot !== cleanRef.current), [snapshot]);

  const payload = useCallback(
    () => ({
      titleFa: base.titleFa.trim(),
      titleEn: base.titleEn.trim(),
      slug: base.slug,
      excerptFa: base.excerptFa,
      excerptEn: base.excerptEn,
      bodyFa: blocksFa,
      bodyEn: blocksEn,
      cover: base.cover,
      verticalId: base.verticalId,
      tagSlugs: base.tagSlugs,
      relatedRecipeIds: base.relatedRecipeIds,
      relatedToolIds: base.relatedToolIds,
      publishDate: new Date(base.publishDate).toISOString(),
      isPro: base.accessLevel !== "public",
      accessLevel: base.accessLevel,
      isSample: base.isSample,
      metaTitleFa: seo.metaTitleFa || null,
      metaTitleEn: seo.metaTitleEn || null,
      metaDescriptionFa: seo.metaDescriptionFa || null,
      metaDescriptionEn: seo.metaDescriptionEn || null,
    }),
    [base, blocksFa, blocksEn, seo],
  );

  const saveNow = useCallback(
    async (mode: "autosave" | "explicit") => {
      setSaving(true);
      try {
        const res = await fetch(`/api/admin/articles/${initial.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload()),
        });
        if (res.status === 409) {
          if (mode === "explicit") toast({ title: "Slug taken", variant: "destructive" });
          return;
        }
        if (!res.ok) throw new Error();
        cleanRef.current = snapshot;
        setAutosaveDirty(false);
        if (mode === "explicit") toast({ title: "Saved", description: "Draft stored in PostgreSQL." });
      } catch {
        if (mode === "explicit") toast({ title: "Save failed", variant: "destructive" });
      } finally {
        setSaving(false);
      }
    },
    [initial.id, payload, snapshot, toast],
  );

  useEffect(() => {
    const iv = setInterval(() => {
      if (autosaveDirty && !saving) void saveNow("autosave");
    }, 15_000);
    return () => clearInterval(iv);
  }, [autosaveDirty, saving, saveNow]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => autosaveDirty && e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [autosaveDirty]);

  useEffect(() => {
    fetch("/api/admin/registries")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRegistries(d))
      .catch(() => undefined);
  }, []);

  async function doPublish(locale: "fa" | "en" | "all", action: "publish" | "unpublish") {
    setPublishing(`${locale}:${action}`);
    try {
      const res = await fetch(`/api/admin/articles/${initial.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, action }),
      });
      const data = (await res.json()) as { published?: boolean; statusFa?: string; statusEn?: string; touched?: string[] };
      if (!res.ok) throw new Error();
      setPub({ published: data.published ?? false, statusFa: data.statusFa ?? "draft", statusEn: data.statusEn ?? "draft" });
      toast(
        action === "publish"
          ? { title: "منتشر شد — در دسترس عموم", description: `${data.touched?.length ?? 0} routes revalidated.` }
          : { title: "Unpublished" },
      );
    } catch {
      toast({ title: "Publish failed", variant: "destructive" });
    } finally {
      setPublishing(null);
    }
  }

  async function doDelete() {
    const res = await fetch(`/api/admin/articles/${initial.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Article deleted", description: "Reverse links scrubbed from recipes." });
      router.push("/admin/articles");
    } else {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  }

  async function addTag(raw: string) {
    const name = raw.trim();
    if (!name) return;
    const existing = registries?.tags.find(
      (t) => t.nameFa === name || t.nameEn.toLowerCase() === name.toLowerCase() || t.slug === name,
    );
    if (existing) {
      if (!base.tagSlugs.includes(existing.slug)) setBase((b) => ({ ...b, tagSlugs: [...b.tagSlugs, existing.slug] }));
      setTagInput("");
      return;
    }
    const res = await fetch("/api/admin/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nameFa: name, nameEn: name }),
    });
    if (res.status === 201) {
      const data = (await res.json()) as { id: string };
      const tag = { id: data.id, slug: data.id ? name : name, nameFa: name, nameEn: name };
      // refetch registries to get the true slug
      const fresh = await fetch("/api/admin/registries").then((r) => r.json());
      if (fresh?.tags) {
        setRegistries(fresh);
        const real = fresh.tags.find((t: { nameFa: string }) => t.nameFa === name);
        if (real && !base.tagSlugs.includes(real.slug)) {
          setBase((b) => ({ ...b, tagSlugs: [...b.tagSlugs, real.slug] }));
        }
      }
      void tag;
      setTagInput("");
      toast({ title: `Tag created` });
    }
  }

  const blocks = lang === "fa" ? blocksFa : blocksEn;
  const setBlocks = lang === "fa" ? setBlocksFa : setBlocksEn;

  function patchBlock(i: number, patch: Partial<Extract<ArticleBlock, { type: "paragraph" }>>) {
    setBlocks((prev) =>
      prev.map((b, idx) => (idx === i && b.type === "paragraph" ? { ...b, ...patch } : b)),
    );
  }
  function patchImage(i: number, patch: Partial<Extract<ArticleBlock, { type: "image" }>>) {
    setBlocks((prev) =>
      prev.map((b, idx) => (idx === i && b.type === "image" ? { ...b, ...patch } : b)),
    );
  }
  function patchVideo(i: number, patch: Partial<Extract<ArticleBlock, { type: "video" }>>) {
    setBlocks((prev) =>
      prev.map((b, idx) => (idx === i && b.type === "video" ? { ...b, ...patch } : b)),
    );
  }
  function addBlock(kind: "paragraph" | "image" | "video") {
    setBlocks((prev) => [
      ...prev,
      kind === "paragraph"
        ? { type: "paragraph", text: "" }
        : kind === "image"
          ? { type: "image", src: "" }
          : { type: "video", url: "" },
    ]);
  }
  function removeBlock(i: number) {
    setBlocks((prev) => prev.filter((_, idx) => idx !== i));
  }
  function moveBlock(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  const labelCls = "font-mono text-xs uppercase tracking-wider";

  return (
    <div className="kb-aware space-y-4" dir="ltr">
      {/* header */}
      <Surface variant="raised" className="space-y-3 p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft" data-number-locale="latin">article editor · /log/{base.slug}</p>
            <h1 dir="rtl" className="truncate text-lg font-bold">{base.titleFa || "—"}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ink" onClick={() => void saveNow("explicit")} disabled={saving}>
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />} Save
            </Button>
            <Badge variant={autosaveDirty ? "mustard" : "success"} size="sm" data-number-locale="latin">
              {autosaveDirty ? "unsaved · autosave 15s" : "all saved"}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">publish:</span>
          {(["fa", "en"] as const).map((loc) => {
            const on = loc === "fa" ? pub.statusFa === "published" : pub.statusEn === "published";
            return (
              <Button
                key={loc}
                size="sm"
                variant={on ? "success" : "outline"}
                onClick={() => void doPublish(loc, on ? "unpublish" : "publish")}
                disabled={!!publishing}
              >
                {on ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}{loc.toUpperCase()}
              </Button>
            );
          })}
          <Button size="sm" variant={pub.published ? "default" : "outline"} onClick={() => void doPublish("all", pub.published ? "unpublish" : "publish")} disabled={!!publishing}>
            <Globe className="h-3.5 w-3.5" aria-hidden />{pub.published ? "PUBLIC" : "HIDDEN"}
          </Button>
        </div>
      </Surface>

      {/* tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList aria-label="Editor sections" className="w-full justify-start overflow-x-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {tab === "CONTENT" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Identity</h2>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-fa">عنوان فارسی</Label>
              <Input id="ae-fa" dir="rtl" value={base.titleFa} onChange={(e) => setBase((b) => ({ ...b, titleFa: e.target.value }))} className="text-right" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-en">English title</Label>
              <Input id="ae-en" value={base.titleEn} onChange={(e) => setBase((b) => ({ ...b, titleEn: e.target.value }))} className="font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ae-slug">Slug</Label>
                <Input id="ae-slug" value={base.slug} onChange={(e) => setBase((b) => ({ ...b, slug: e.target.value }))} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls} htmlFor="ae-date">Publish date</Label>
                <Input id="ae-date" type="date" value={base.publishDate} onChange={(e) => setBase((b) => ({ ...b, publishDate: e.target.value }))} className="font-mono" data-number-locale="latin" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-vert">World</Label>
              <Select value={base.verticalId} onValueChange={(v) => setBase((b) => ({ ...b, verticalId: v }))}>
                <SelectTrigger id="ae-vert" className="w-full font-mono text-xs uppercase"><SelectValue /></SelectTrigger>
                <SelectContent className="font-mono text-xs">
                  {(registries?.verticals ?? []).map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.nameEn.toUpperCase()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-cover">Cover image URL</Label>
              <Input id="ae-cover" value={base.cover} onChange={(e) => setBase((b) => ({ ...b, cover: e.target.value }))} placeholder="/uploads/… or /img/…" className="font-mono text-xs" />
              <PickMediaButton onPick={(url) => setBase((b) => ({ ...b, cover: url }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className={labelCls}>سطح دسترسی محتوا</Label>
                <Select value={base.accessLevel} onValueChange={(value: "public" | "club" | "pro") => setBase((b) => ({ ...b, accessLevel: value, isPro: value !== "public" }))}>
                  <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">عمومی</SelectItem>
                    <SelectItem value="club">بایت‌کلاب</SelectItem>
                    <SelectItem value="pro">بایت حرفه‌ای</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Surface variant="inset" asChild className="flex min-h-10 cursor-pointer items-center gap-2.5 px-3 text-sm">
                <label>
                  <Switch checked={base.isSample} onCheckedChange={(checked) => setBase((b) => ({ ...b, isSample: checked }))} />
                  <span>نمونهٔ رایگان برای پیش‌نمایش کلاب</span>
                </label>
              </Surface>
            </div>
          </Surface>

          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Excerpt</h2>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-ex-fa">خلاصه (FA)</Label>
              <Textarea id="ae-ex-fa" dir="rtl" value={base.excerptFa} onChange={(e) => setBase((b) => ({ ...b, excerptFa: e.target.value }))} className="min-h-[80px] text-right" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="ae-ex-en">Excerpt (EN)</Label>
              <Textarea id="ae-ex-en" value={base.excerptEn} onChange={(e) => setBase((b) => ({ ...b, excerptEn: e.target.value }))} className="min-h-[80px]" />
            </div>
          </Surface>

          {/* BODY BLOCKS — one locale at a time */}
          <Surface variant="raised" className="space-y-3 p-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Body — paragraph blocks</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["fa", "en"] as const).map((l) => (
                  <Button key={l} size="xs" variant={lang === l ? "ink" : "outline"} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}>
                    {l}
                  </Button>
                ))}
                <span className="flex items-center gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => addBlock("paragraph")}>
                    <Plus className="h-3 w-3" aria-hidden /> paragraph
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => addBlock("image")}>
                    <Plus className="h-3 w-3" aria-hidden /> image
                  </Button>
                </span>
              </div>
            </div>
            <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
              one block = one paragraph (public retro template renders plain paragraphs — no fake WYSIWYG; image blocks land in R4c on this same model)
            </p>
            {blocks.length === 0 && (
              <p className="font-mono text-xs text-ink-soft">empty body — add the first block</p>
            )}
            <ol className="space-y-2">
              {blocks.map((b, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Badge variant="solidBrand" size="sm" className="mt-2 w-9 justify-center font-mono" data-number-locale="latin">{String(i + 1).padStart(2, "0")}</Badge>
                  {b.type === "paragraph" ? (
                    <Textarea
                      dir={lang === "fa" ? "rtl" : "ltr"}
                      aria-label={`body block ${i + 1} (${lang})`}
                      value={b.text}
                      onChange={(e) => patchBlock(i, { text: e.target.value })}
                      className={cn("min-h-[70px] flex-1", lang === "fa" && "text-right")}
                    />
                  ) : b.type === "video" ? (
                    <Surface variant="inset" className="flex-1 space-y-1.5 p-2">
                      <Input
                        dir="ltr"
                        aria-label={`video url block ${i + 1}`}
                        value={b.url}
                        onChange={(e) => patchVideo(i, { url: e.target.value })}
                        placeholder="https://youtube.com/... | instagram.com/reel/... | aparat.com/v/..."
                        className="h-9 font-mono text-xs"
                      />
                    </Surface>
                  ) : (
                    <Surface variant="inset" className="flex-1 space-y-1.5 p-2">
                      <div className="flex items-center gap-2">
                        <Input
                          dir="ltr"
                          aria-label={`image src block ${i + 1}`}
                          value={b.src}
                          onChange={(e) => patchImage(i, { src: e.target.value })}
                          placeholder="/uploads/… image url"
                          className="h-9 flex-1 font-mono text-xs"
                        />
                        <PickMediaButton label="pick" onPick={(url) => patchImage(i, { src: url })} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          dir="rtl"
                          aria-label={`image alt fa block ${i + 1}`}
                          value={b.alt_fa ?? ""}
                          onChange={(e) => patchImage(i, { alt_fa: e.target.value || undefined })}
                          placeholder="متن جایگزین (FA)"
                          className="h-8 text-right text-xs"
                        />
                        <Input
                          aria-label={`image alt en block ${i + 1}`}
                          value={b.alt_en ?? ""}
                          onChange={(e) => patchImage(i, { alt_en: e.target.value || undefined })}
                          placeholder="alt (EN)"
                          className="h-8 font-mono text-xs"
                        />
                      </div>
                    </Surface>
                  )}
                  <div className="mt-1 flex flex-col gap-1">
                    <Button type="button" size="icon-xs" variant="outline" aria-label={`move block ${i + 1} up`} disabled={i === 0} onClick={() => moveBlock(i, -1)}>↑</Button>
                    <Button type="button" size="icon-xs" variant="outline" aria-label={`move block ${i + 1} down`} disabled={i === blocks.length - 1} onClick={() => moveBlock(i, 1)}>↓</Button>
                    <Button type="button" size="icon-xs" variant="destructive" aria-label={`delete block ${i + 1}`} onClick={() => removeBlock(i)}>✕</Button>
                  </div>
                </li>
              ))}
            </ol>
          </Surface>
        </div>
      )}

      {tab === "LINKS" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Tags</h2>
            <div className="flex flex-wrap gap-1.5">
              {base.tagSlugs.map((slug) => {
                const t = registries?.tags.find((x) => x.slug === slug);
                return (
                  <Badge key={slug} variant="neutral" size="sm" dir="rtl" className="gap-1">
                    {t?.nameFa ?? slug}
                    <button type="button" aria-label={`remove tag ${slug}`} onClick={() => setBase((b) => ({ ...b, tagSlugs: b.tagSlugs.filter((s) => s !== slug) }))} className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10">✕</button>
                  </Badge>
                );
              })}
              {base.tagSlugs.length === 0 && <span className="font-mono text-[10px] text-ink-soft">no tags</span>}
            </div>
            <Input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); void addTag(tagInput); }
              }}
              list="tag-sugg"
              placeholder="type + Enter — creates on the fly"
              aria-label="add tag"
            />
            <datalist id="tag-sugg">
              {(registries?.tags ?? []).map((t) => <option key={t.id} value={t.nameFa} />)}
            </datalist>
          </Surface>

          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Related recipes</h2>
            <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
              linking a recipe ALSO adds this article to the recipe page's «مقالات مرتبط» — bidirectional, maintained automatically.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {base.relatedRecipeIds.map((slug) => {
                const r = registries?.recipesLight.find((x) => x.slug === slug);
                return (
                  <Badge key={slug} variant="neutral" size="sm" dir="rtl" className="gap-1">
                    {r?.titleFa ?? slug}
                    <button type="button" aria-label={`remove ${slug}`} onClick={() => setBase((b) => ({ ...b, relatedRecipeIds: b.relatedRecipeIds.filter((s) => s !== slug) }))} className="ml-0.5 rounded-sm px-0.5 font-mono text-[10px] text-brand-deep hover:bg-brand/10">✕</button>
                  </Badge>
                );
              })}
              {base.relatedRecipeIds.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
            </div>
            <Select value="" onValueChange={(slug) => {
              if (!slug || base.relatedRecipeIds.includes(slug)) return;
              setBase((b) => ({ ...b, relatedRecipeIds: [...b.relatedRecipeIds, slug] }));
            }}>
              <SelectTrigger aria-label="add related recipe" className="h-9 w-full font-mono text-xs"><SelectValue placeholder="+ add recipe…" /></SelectTrigger>
              <SelectContent className="max-h-60 font-mono text-xs">
                {(registries?.recipesLight ?? [])
                  .filter((r) => !base.relatedRecipeIds.includes(r.slug))
                  .map((r) => <SelectItem key={r.id} value={r.slug}>{r.titleFa} — {r.titleEn}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="border-t-2 border-line pt-3">
              <RelatedToolsChecklist
                value={base.relatedToolIds}
                onChange={(relatedToolIds) => setBase((b) => ({ ...b, relatedToolIds }))}
                verticalId={base.verticalId}
                compact
              />
            </div>
            <div className="border-t-2 border-line pt-3">
              <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete article
              </Button>
            </div>
          </Surface>
        </div>
      )}

      {tab === "SEO" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">SEO fields</h2>
            {([
              ["metaTitleFa", "Meta title (FA)", true, false],
              ["metaTitleEn", "Meta title (EN)", false, false],
              ["metaDescriptionFa", "Meta description (FA)", true, true],
              ["metaDescriptionEn", "Meta description (EN)", false, true],
            ] as const).map(([key, label, rtl, isArea]) => (
              <div key={key} className="space-y-1.5">
                <Label className={labelCls}>{label}</Label>
                {isArea ? (
                  <Textarea dir={rtl ? "rtl" : "ltr"} value={seo[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} className={cn("min-h-[60px]", rtl && "text-right")} />
                ) : (
                  <Input dir={rtl ? "rtl" : "ltr"} value={seo[key]} onChange={(e) => setSeo((s) => ({ ...s, [key]: e.target.value }))} className={rtl ? "text-right" : undefined} />
                )}
              </div>
            ))}
          </Surface>
          <Surface variant="raised" className="space-y-3 p-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Google preview</h2>
            {(["fa", "en"] as const).map((loc) => {
              const title = (loc === "fa" ? seo.metaTitleFa || base.titleFa : seo.metaTitleEn || base.titleEn);
              const desc = (loc === "fa" ? seo.metaDescriptionFa || base.excerptFa : seo.metaDescriptionEn || base.excerptEn);
              return (
                <div key={loc} className="space-y-1 rounded-base border-2 border-border bg-white p-3" dir={loc === "fa" ? "rtl" : "ltr"}>
                  <p className={cn("text-[#1a0dab] text-lg leading-snug", loc === "fa" && "text-right")}>{title.slice(0, 60)}{title.length > 60 ? "…" : ""}</p>
                  <p className="font-mono text-xs text-[#006621]">byte.food › log › {base.slug}</p>
                  <p className={cn("text-sm leading-snug text-[#545454]", loc === "fa" && "text-right")}>{desc.slice(0, 155)}{desc.length > 155 ? "…" : ""}</p>
                </div>
              );
            })}
          </Surface>
        </div>
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete article?</AlertDialogTitle>
            <AlertDialogDescription>
              «{base.titleFa}» is removed and its reverse links are scrubbed from every recipe's «مقالات مرتبط».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
