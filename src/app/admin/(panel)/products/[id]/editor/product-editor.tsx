"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Globe, LoaderCircle, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import type { AdminProductFull } from "@/lib/repositories/products";

type RegistryBundle = {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  tags: { id: string; slug: string; nameFa: string; nameEn: string }[];
  recipesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
};

export function ProductEditor({ initial }: { initial: AdminProductFull }) {
  const router = useRouter();
  const { toast } = useToast();

  const [base, setBase] = useState({
    nameFa: initial.nameFa,
    nameEn: initial.nameEn,
    slug: initial.slug,
    blurbFa: initial.blurbFa,
    blurbEn: initial.blurbEn,
    whyChoseFa: initial.whyChoseFa ?? "",
    whyChoseEn: initial.whyChoseEn ?? "",
    priceToman: initial.priceAmountToman ?? "",
    image: initial.image ?? "",
    imagesText: initial.images.join("\n"),
    verticalId: initial.verticalId ?? "",
    category: initial.category ?? "",
    inStock: initial.inStock,
    stockQuantity: initial.stockQuantity?.toString() ?? "",
    sku: initial.sku ?? "",
    tagSlugs: initial.tagSlugs,
    relatedRecipeIds: initial.relatedRecipeIds,
    isPro: initial.isPro,
  });
  const [pub, setPub] = useState({
    published: initial.published,
    statusFa: initial.statusFa,
    statusEn: initial.statusEn,
  });
  const [registries, setRegistries] = useState<RegistryBundle | null>(null);
  const [autosaveDirty, setAutosaveDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");

  const snapshot = useMemo(() => JSON.stringify(base), [base]);
  const cleanRef = useRef(snapshot);
  useEffect(() => setAutosaveDirty(snapshot !== cleanRef.current), [snapshot]);

  const payload = useCallback(
    () => ({
      nameFa: base.nameFa.trim(),
      nameEn: base.nameEn.trim(),
      slug: base.slug,
      blurbFa: base.blurbFa,
      blurbEn: base.blurbEn,
      whyChoseFa: base.whyChoseFa || null,
      whyChoseEn: base.whyChoseEn || null,
      priceFa: null,
      priceEn: null,
      priceAmountToman: base.priceToman || null,
      image: base.image || null,
      images: base.imagesText.split("\n").map((s) => s.trim()).filter(Boolean),
      verticalId: base.verticalId && base.verticalId !== "none" ? base.verticalId : null,
      category: base.category || null,
      inStock: base.inStock,
      stockQuantity: base.stockQuantity.trim() === "" ? null : Number(base.stockQuantity),
      sku: base.sku || null,
      tagSlugs: base.tagSlugs,
      relatedRecipeIds: base.relatedRecipeIds,
      isPro: base.isPro,
    }),
    [base],
  );

  const saveNow = useCallback(
    async (mode: "autosave" | "explicit") => {
      setSaving(true);
      try {
        const res = await fetch(`/api/admin/products/${initial.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload()),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 409) {
          if (mode === "explicit") {
            toast({
              title:
                data.error === "sku_taken"
                  ? "SKU taken"
                  : data.error === "stock_below_reserved"
                    ? "Stock cannot be lower than active reservations"
                    : data.error === "slug_taken"
                      ? "Slug taken"
                      : "Product conflict",
              variant: "destructive",
            });
          }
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
      const res = await fetch(`/api/admin/products/${initial.id}/publish`, {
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
    const res = await fetch(`/api/admin/products/${initial.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Product deleted" });
      router.push("/admin/products");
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
      const fresh = await fetch("/api/admin/registries").then((r) => r.json());
      if (fresh?.tags) {
        setRegistries(fresh);
        const real = fresh.tags.find((t: { nameFa: string }) => t.nameFa === name);
        if (real && !base.tagSlugs.includes(real.slug)) setBase((b) => ({ ...b, tagSlugs: [...b.tagSlugs, real.slug] }));
      }
      setTagInput("");
      toast({ title: "Tag created" });
    }
  }

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";
  const labelCls = "font-mono text-xs uppercase tracking-wider";

  return (
    <div className="kb-aware space-y-4" dir="ltr">
      <div className="space-y-3 surface-raised p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">product editor · /shop/{base.slug}</p>
            <h1 dir="rtl" className="truncate text-lg font-bold">{base.nameFa || "—"}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void saveNow("explicit")} disabled={saving} className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-ink font-mono text-[11px] font-bold uppercase tracking-wider text-cream shadow-hard-sm hover:bg-ink-soft">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />} Save
            </Button>
            <span className={cn("border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest", autosaveDirty ? "border-mustard bg-mustard/20 text-crust" : "border-leaf-deep bg-leaf/10 text-leaf-deep")}>
              {autosaveDirty ? "unsaved · autosave 15s" : "all saved"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">publish:</span>
          {(["fa", "en"] as const).map((loc) => {
            const on = loc === "fa" ? pub.statusFa === "published" : pub.statusEn === "published";
            return (
              <Button key={loc} onClick={() => void doPublish(loc, on ? "unpublish" : "publish")} disabled={!!publishing}
                className={cn("min-h-[36px] border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm", on ? "bg-leaf-deep text-surface hover:bg-leaf-deep" : "bg-surface hover:bg-surface-dim")}>
                {on ? <Eye className="mr-1 inline h-3.5 w-3.5" /> : <EyeOff className="mr-1 inline h-3.5 w-3.5" />}{loc.toUpperCase()}
              </Button>
            );
          })}
          <Button onClick={() => void doPublish("all", pub.published ? "unpublish" : "publish")} disabled={!!publishing}
            className={cn("min-h-[36px] border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm", pub.published ? "bg-brand-deep text-surface hover:bg-brand-deep" : "bg-surface hover:bg-surface-dim")}>
            <Globe className="mr-1 inline h-3.5 w-3.5" />{pub.published ? "PUBLIC" : "HIDDEN"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 surface-raised p-4">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Identity</h2>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-fa">نام فارسی</Label>
            <Input id="pe-fa" dir="rtl" value={base.nameFa} onChange={(e) => setBase((b) => ({ ...b, nameFa: e.target.value }))} className={cn(inputCls, "text-right")} />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-en">English name</Label>
            <Input id="pe-en" value={base.nameEn} onChange={(e) => setBase((b) => ({ ...b, nameEn: e.target.value }))} className={cn(inputCls, "font-mono")} />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-slug">Slug</Label>
            <Input id="pe-slug" value={base.slug} onChange={(e) => setBase((b) => ({ ...b, slug: e.target.value }))} className={cn(inputCls, "font-mono")} />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-price-toman">قیمت (تومان)</Label>
            <Input id="pe-price-toman" inputMode="numeric" dir="ltr" value={base.priceToman} onChange={(e) => setBase((b) => ({ ...b, priceToman: e.target.value }))} placeholder="۹۵۰۰۰۰" className={cn(inputCls, "font-mono")} />
            <p className="font-mono text-[9px] text-ink-soft">عدد صحیح وارد کن؛ مبلغ انگلیسی خودکار به ریال محاسبه می‌شود.</p>
            {!initial.priceAmountToman && (initial.priceFa || initial.priceEn) && <p className="font-mono text-[9px] leading-relaxed text-brand-deep">قیمت‌های متنی قبلی نیازمند بررسی‌اند و تا ثبت مبلغ عددی در سایت نمایش داده نمی‌شوند: {initial.priceFa ?? "—"} · {initial.priceEn ?? "—"}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="pe-sku">SKU</Label>
              <Input id="pe-sku" value={base.sku} onChange={(e) => setBase((b) => ({ ...b, sku: e.target.value }))} className={cn(inputCls, "font-mono text-xs")} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls} htmlFor="pe-cat">Category</Label>
              <Input id="pe-cat" value={base.category} onChange={(e) => setBase((b) => ({ ...b, category: e.target.value }))} className={cn(inputCls, "font-mono text-xs")} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-vert">World</Label>
            <Select value={base.verticalId} onValueChange={(v) => setBase((b) => ({ ...b, verticalId: v }))}>
              <SelectTrigger id="pe-vert" className={cn(inputCls, "w-full font-mono text-xs uppercase")}><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent className="border-2 border-ink font-mono text-xs">
                <SelectItem value="none">— none —</SelectItem>
                {(registries?.verticals ?? []).map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.nameEn.toUpperCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider">
            <Switch checked={base.inStock} onCheckedChange={(c) => setBase((b) => ({ ...b, inStock: c }))} />
            IN STOCK
          </label>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-stock-quantity">موجودی عددی</Label>
            <Input
              id="pe-stock-quantity"
              inputMode="numeric"
              dir="ltr"
              value={base.stockQuantity}
              onChange={(event) => setBase((b) => ({ ...b, stockQuantity: event.target.value.replace(/[^0-9]/g, "") }))}
              max={2_147_483_647}
              placeholder="بدون پیگیری عددی"
              className={cn(inputCls, "font-mono")}
            />
            <p className="font-mono text-[9px] text-ink-soft">خالی = پیگیری عددی خاموش؛ صفر = ناموجود. موجودی کمتر از رزروهای فعال پذیرفته نمی‌شود.</p>
            <p className="font-mono text-[9px] text-ink-soft">رزرو موقت فعال: {initial.reservedQuantity} عدد.</p>
          </div>
        </div>

        <div className="space-y-3 surface-raised p-4">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Copy</h2>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-blurb-fa">معرفی (FA)</Label>
            <Textarea id="pe-blurb-fa" dir="rtl" value={base.blurbFa} onChange={(e) => setBase((b) => ({ ...b, blurbFa: e.target.value }))} className="min-h-[60px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-blurb-en">Blurb (EN)</Label>
            <Textarea id="pe-blurb-en" value={base.blurbEn} onChange={(e) => setBase((b) => ({ ...b, blurbEn: e.target.value }))} className="min-h-[60px] border-2 border-ink bg-cream text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-why-fa">چرا این را انتخاب کردیم (FA)</Label>
            <Textarea id="pe-why-fa" dir="rtl" value={base.whyChoseFa} onChange={(e) => setBase((b) => ({ ...b, whyChoseFa: e.target.value }))} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-why-en">Why we chose it (EN)</Label>
            <Textarea id="pe-why-en" value={base.whyChoseEn} onChange={(e) => setBase((b) => ({ ...b, whyChoseEn: e.target.value }))} className="min-h-[70px] border-2 border-ink bg-cream text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-img">Primary image URL</Label>
            <Input id="pe-img" value={base.image} onChange={(e) => setBase((b) => ({ ...b, image: e.target.value }))} className={cn(inputCls, "font-mono text-xs")} />
            <PickMediaButton onPick={(url) => setBase((b) => ({ ...b, image: url }))} />
          </div>
          <div className="space-y-1.5">
            <Label className={labelCls} htmlFor="pe-imgs">Gallery URLs (one per line)</Label>
            <Textarea id="pe-imgs" value={base.imagesText} onChange={(e) => setBase((b) => ({ ...b, imagesText: e.target.value }))} className="min-h-[60px] border-2 border-ink bg-cream font-mono text-xs" />
            <PickMediaButton label="add to gallery" onPick={(url) => setBase((b) => ({ ...b, imagesText: b.imagesText ? `${b.imagesText.replace(/\n$/, "")}\n${url}` : url }))} />
          </div>
        </div>

        <div className="space-y-3 surface-raised p-4">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Tags</h2>
          <div className="flex flex-wrap gap-1.5">
            {base.tagSlugs.map((slug) => {
              const t = registries?.tags.find((x) => x.slug === slug);
              return (
                <span key={slug} dir="rtl" className="flex items-center gap-1 border-2 border-ink bg-cream px-2 py-0.5 text-xs">
                  {t?.nameFa ?? slug}
                  <button type="button" aria-label={`remove ${slug}`} onClick={() => setBase((b) => ({ ...b, tagSlugs: b.tagSlugs.filter((s) => s !== slug) }))} className="font-mono text-[10px] text-brand-deep">✕</button>
                </span>
              );
            })}
            {base.tagSlugs.length === 0 && <span className="font-mono text-[10px] text-ink-soft">no tags</span>}
          </div>
          <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addTag(tagInput); } }}
            placeholder="type + Enter — creates on the fly" aria-label="add tag" className={cn(inputCls, "text-sm")} />
        </div>

        <div className="space-y-3 surface-raised p-4">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Related recipes</h2>
          <div className="flex flex-wrap gap-1.5">
            {base.relatedRecipeIds.map((slug) => {
              const r = registries?.recipesLight.find((x) => x.slug === slug);
              return (
                <span key={slug} dir="rtl" className="flex items-center gap-1 border-2 border-ink bg-cream px-2 py-0.5 text-xs">
                  {r?.titleFa ?? slug}
                  <button type="button" aria-label={`remove ${slug}`} onClick={() => setBase((b) => ({ ...b, relatedRecipeIds: b.relatedRecipeIds.filter((s) => s !== slug) }))} className="font-mono text-[10px] text-brand-deep">✕</button>
                </span>
              );
            })}
            {base.relatedRecipeIds.length === 0 && <span className="font-mono text-[10px] text-ink-soft">none</span>}
          </div>
          <Select value="" onValueChange={(slug) => {
            if (!slug || base.relatedRecipeIds.includes(slug)) return;
            setBase((b) => ({ ...b, relatedRecipeIds: [...b.relatedRecipeIds, slug] }));
          }}>
            <SelectTrigger aria-label="add related recipe" className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs"><SelectValue placeholder="+ add recipe…" /></SelectTrigger>
            <SelectContent className="max-h-60 border-2 border-ink font-mono text-xs">
              {(registries?.recipesLight ?? []).filter((r) => !base.relatedRecipeIds.includes(r.slug))
                .map((r) => <SelectItem key={r.id} value={r.slug}>{r.titleFa} — {r.titleEn}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="border-t-2 border-line pt-3">
            <Button variant="outline" onClick={() => setDeleteOpen(true)} className="min-h-[38px] border-2 border-brand-deep bg-surface font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:bg-brand/10">
              <Trash2 className="mr-1 inline h-3.5 w-3.5" /> Delete product
            </Button>
          </div>
        </div>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete product?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">«{base.nameFa}» is removed permanently (variants cascade).</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void doDelete(); }} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
