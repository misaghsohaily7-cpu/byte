"use client";

/**
 * /admin/products/[id]/edit client (B4) — simple product form, mirroring
 * the B2/B3 editor patterns. Save → PUT /api/admin/products/<slug>/edit;
 * Cancel → /admin/content. Slug displayed, never editable.
 * Gallery textarea: one URL per line → sanitized (trim/dedupe) →
 * imagesJson array on the server.
 * NOTE: the Product model HAS SEO meta columns (metaTitle/metaDescription,
 * FA+EN) — SEO.DAT section below edits them.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
/* D2 — field affordances (caps mirror editSchema in /api/admin/products) */
import { CharMeter, RequiredMark, overCap, CHAR_OVERFLOW_HINT } from "@/components/admin/field-affordances";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ImageUpload } from "@/components/admin/image-upload";

type TagOption = { id: string; slug: string; nameFa: string; nameEn: string };
type VerticalOption = { id: string; nameFa: string; nameEn: string };

export type ProductEditData = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  blurbFa: string;
  blurbEn: string;
  priceFa: string | null;
  priceEn: string | null;
  priceAmountToman: string | null;
  image: string | null;
  whyChoseFa: string | null;
  whyChoseEn: string | null;
  imagesText: string;
  verticalId: string | null;
  category: string | null;
  inStock: boolean;
  stockQuantity: number | null;
  reservedQuantity: number;
  sku: string | null;
  tagSlugs: string[];
  published: boolean;
  // U — shell publish badge state (read-only here; publish lives in the shell)
  statusFa: string;
  statusEn: string;
  isPro: boolean;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
};

/* D2 client-side caps — mirror of the live edit-schema numbers. */
const CAPS = {
  name: 120,
  blurb: 2000,
  metaTitle: 200,
  metaDescription: 400,
} as const;

function Field({
  label,
  hint,
  required = false,
  children,
}: {
  label: string;
  hint?: string;
  /** D2 — zod requires this field on the server → mark it client-side too */
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </label>
  );
}

function BilingualGroup({
  fa,
  en,
  required = false,
  faNode,
  enNode,
}: {
  fa: string;
  en: string;
  required?: boolean;
  faNode: React.ReactNode;
  enNode: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label={`${fa} (FA)`} required={required}>{faNode}</Field>
      <Field label={`${en} (EN)`} required={required}>{enNode}</Field>
    </div>
  );
}

export function ProductEditClient({
  product,
  verticals,
  tags,
  activeSection,
  onDirtyChange,
}: {
  product: ProductEditData;
  verticals: VerticalOption[];
  tags: TagOption[];
  activeSection?: "BASE" | "COMMERCE" | "MEDIA" | "SEO";
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [nameFa, setNameFa] = useState(product.nameFa);
  const [nameEn, setNameEn] = useState(product.nameEn);
  const [blurbFa, setBlurbFa] = useState(product.blurbFa);
  const [blurbEn, setBlurbEn] = useState(product.blurbEn);
  const [priceToman, setPriceToman] = useState(product.priceAmountToman ?? "");
  const [image, setImage] = useState(product.image ?? "");
  const [whyChoseFa, setWhyChoseFa] = useState(product.whyChoseFa ?? "");
  const [whyChoseEn, setWhyChoseEn] = useState(product.whyChoseEn ?? "");
  const [imagesText, setImagesText] = useState(product.imagesText);
  const [verticalId, setVerticalId] = useState(product.verticalId ?? "");
  const [category, setCategory] = useState(product.category ?? "");
  const [inStock, setInStock] = useState(product.inStock);
  const [stockQuantity, setStockQuantity] = useState(product.stockQuantity?.toString() ?? "");
  const [sku, setSku] = useState(product.sku ?? "");
  const [isPro, setIsPro] = useState(product.isPro);
  const [metaTitleFa, setMetaTitleFa] = useState(product.metaTitleFa ?? "");
  const [metaTitleEn, setMetaTitleEn] = useState(product.metaTitleEn ?? "");
  const [metaDescriptionFa, setMetaDescriptionFa] = useState(product.metaDescriptionFa ?? "");
  const [metaDescriptionEn, setMetaDescriptionEn] = useState(product.metaDescriptionEn ?? "");
  const [selectedTags, setSelectedTags] = useState<Set<string>>(
    new Set(product.tagSlugs),
  );

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ nameFa?: string; nameEn?: string }>({});

  const dirtyCbRef = useRef(onDirtyChange);
  const snapshot = JSON.stringify({ nameFa, nameEn, blurbFa, blurbEn, priceToman, image, whyChoseFa, whyChoseEn, imagesText, verticalId, category, inStock, stockQuantity, sku, isPro, tags: [...selectedTags], metaTitleFa, metaTitleEn, metaDescriptionFa, metaDescriptionEn });
  const snapshotRef = useRef(snapshot);
  const cleanRef = useRef(snapshot);

  useEffect(() => {
    dirtyCbRef.current = onDirtyChange;
    snapshotRef.current = snapshot;
  }, [onDirtyChange, snapshot]);
  useEffect(() => {
    dirtyCbRef.current?.(snapshot !== cleanRef.current);
  }, [snapshot]);

  function toggleTag(slug: string) {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function validate(): boolean {
    const e: { nameFa?: string; nameEn?: string } = {};
    if (nameFa.trim().length < 2) e.nameFa = "required (min 2 chars)";
    if (nameEn.trim().length < 2) e.nameEn = "required (min 2 chars)";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSave() {
    if (saving) return;
    /* D2 — courtesy char-limit block (server zod stays THE boundary). */
    if (
      overCap([
        { value: nameFa, max: CAPS.name },
        { value: nameEn, max: CAPS.name },
        { value: blurbFa, max: CAPS.blurb },
        { value: blurbEn, max: CAPS.blurb },
        { value: metaTitleFa, max: CAPS.metaTitle },
        { value: metaTitleEn, max: CAPS.metaTitle },
        { value: metaDescriptionFa, max: CAPS.metaDescription },
        { value: metaDescriptionEn, max: CAPS.metaDescription },
      ])
    ) {
      toast({ title: "Too long", description: CHAR_OVERFLOW_HINT, variant: "destructive" });
      return;
    }
    if (!validate()) {
      toast({
        title: "Validation failed",
        description: "Both names are required (min 2 chars).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.slug)}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: nameFa.trim(),
          nameEn: nameEn.trim(),
          blurbFa,
          blurbEn,
          priceFa: null,
          priceEn: null,
          priceAmountToman: priceToman.trim() || null,
          image: image.trim() || null,
          whyChoseFa: whyChoseFa.trim() || null,
          whyChoseEn: whyChoseEn.trim() || null,
          inStock,
          stockQuantity: stockQuantity.trim() === "" ? null : Number(stockQuantity),
          sku: sku.trim() || null,
          images: imagesText
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          category: category.trim() || null,
          isPro,
          verticalId: verticalId.trim() || null,
          tagSlugs: [...selectedTags],
          metaTitleFa: metaTitleFa.trim() || null,
          metaTitleEn: metaTitleEn.trim() || null,
          metaDescriptionFa: metaDescriptionFa.trim() || null,
          metaDescriptionEn: metaDescriptionEn.trim() || null,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({
        title: "Saved",
        description: `${product.slug} updated — public pages revalidated.`,
      });
      router.refresh();
      cleanRef.current = snapshotRef.current;
      dirtyCbRef.current?.(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown";
      toast({
        title: "Save failed",
        description:
          msg === "forbidden"
            ? "Your role cannot edit products."
            : msg === "sku_conflict"
              ? "That SKU is already used by another product."
              : msg === "stock_below_reserved"
                ? "Stock cannot be lower than active reservations."
              : "The product was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  const show = (s: "BASE" | "COMMERCE" | "MEDIA" | "SEO") =>
    activeSection === undefined || activeSection === s;

  return (
    <div className="space-y-6">
      {/* ---- basics ---- */}
      {show("BASE") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BASICS.SYS
        </p>
        <BilingualGroup
          fa="Name"
          en="Name"
          required
          faNode={
            <>
              <Input
                value={nameFa}
                onChange={(e) => setNameFa(e.target.value)}
                dir="rtl"
                required
                aria-invalid={Boolean(errors.nameFa)}
              />
              <CharMeter value={nameFa} max={CAPS.name} />
              {errors.nameFa && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.nameFa}</span>
              )}
            </>
          }
          enNode={
            <>
              <Input
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                dir="ltr"
                required
                aria-invalid={Boolean(errors.nameEn)}
              />
              <CharMeter value={nameEn} max={CAPS.name} />
              {errors.nameEn && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.nameEn}</span>
              )}
            </>
          }
        />
        <BilingualGroup
          fa="Blurb"
          en="Blurb"
          faNode={
            <>
              <Textarea value={blurbFa} onChange={(e) => setBlurbFa(e.target.value)} dir="rtl" rows={3} />
              <CharMeter value={blurbFa} max={CAPS.blurb} />
            </>
          }
          enNode={
            <>
              <Textarea value={blurbEn} onChange={(e) => setBlurbEn(e.target.value)} dir="ltr" rows={3} />
              <CharMeter value={blurbEn} max={CAPS.blurb} />
            </>
          }
        />
        <BilingualGroup
          fa="Why we chose it"
          en="Why we chose it"
          faNode={
            <Textarea value={whyChoseFa} onChange={(e) => setWhyChoseFa(e.target.value)} dir="rtl" rows={3} />
          }
          enNode={
            <Textarea value={whyChoseEn} onChange={(e) => setWhyChoseEn(e.target.value)} dir="ltr" rows={3} />
          }
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Vertical">
            <Select value={verticalId || "none"} onValueChange={(v) => setVerticalId(v === "none" ? "" : v)}>
              <SelectTrigger dir="ltr">
                <SelectValue placeholder="select vertical" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— none —</SelectItem>
                {verticals.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nameEn} / {v.nameFa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Category" hint="raw taxonomy string">
            <Input value={category} onChange={(e) => setCategory(e.target.value)} dir="ltr" />
          </Field>
        </div>
      </section>
      )}

      {/* ---- pricing ---- */}
      {show("COMMERCE") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          PRICING.SYS
        </p>
        <Field label="قیمت (تومان)" hint={`عدد صحیح وارد کن؛ مبلغ انگلیسی خودکار به ریال محاسبه می‌شود. ${!product.priceAmountToman && (product.priceFa || product.priceEn) ? `قیمت‌های متنی قبلی برای بررسی: ${product.priceFa ?? "—"} · ${product.priceEn ?? "—"}` : ""}`}>
          <Input
            value={priceToman}
            onChange={(e) => setPriceToman(e.target.value)}
            inputMode="numeric"
            dir="ltr"
            placeholder="۹۵۰۰۰۰"
            className="font-mono"
          />
        </Field>
        <Field label="SKU" hint="must be unique across products">
          <Input value={sku} onChange={(e) => setSku(e.target.value)} dir="ltr" className="font-mono" />
        </Field>
      </section>
      )}

      {/* ---- state ---- */}
      {show("COMMERCE") && (
      <section className="surface-raised p-4">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          STATE.SYS
        </p>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
          <label className="flex items-center gap-3">
            <Switch checked={inStock} onCheckedChange={setInStock} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">In stock</span>
          </label>
          <Field label="موجودی عددی" hint={`خالی = موجودی عددی پیگیری نمی‌شود؛ عدد صفر یعنی ناموجود. رزرو فعال: ${product.reservedQuantity} عدد. موجودی کمتر از رزرو پذیرفته نمی‌شود.`}>
            <Input
              value={stockQuantity}
              onChange={(event) => setStockQuantity(event.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
              dir="ltr"
              max={2_147_483_647}
              placeholder="بدون پیگیری عددی"
              className="font-mono"
            />
          </Field>
          <label className="flex items-center gap-3">
            <Switch checked={isPro} onCheckedChange={setIsPro} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">BYTE CLUB (pro)</span>
          </label>
          <span className="font-mono text-[10px] text-ink-soft">
            slug (fixed): <span dir="ltr">{product.slug}</span>
          </span>
        </div>
      </section>
      )}

      {/* ---- tags ---- */}
      {show("BASE") && (
      <section className="surface-raised p-4">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          TAGS.REG ({selectedTags.size} selected)
        </p>
        {tags.length === 0 ? (
          <p className="font-mono text-xs text-ink-soft">no tags in registry</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = selectedTags.has(t.slug);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTag(t.slug)}
                  aria-pressed={on}
                  className={cn(
                    "flex min-h-[36px] items-center gap-2 border-2 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors",
                    on
                      ? "border-ink bg-ink text-cream"
                      : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
                  )}
                >
                  {t.nameEn} / {t.nameFa}
                </button>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* ---- gallery ---- */}
      {show("MEDIA") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          GALLERY.SYS
        </p>
        <Field label="Primary image">
          <ImageUpload value={image} onChange={setImage} label="Primary image" />
        </Field>
        <Field label="Gallery URLs" hint="one URL per line — duplicates and blanks are dropped on save">
          <Textarea
            value={imagesText}
            onChange={(e) => setImagesText(e.target.value)}
            dir="ltr"
            rows={4}
            className="font-mono text-xs"
            placeholder={"/uploads/a.webp\n/uploads/b.webp"}
          />
        </Field>
      </section>
      )}

      {/* ---- seo meta ---- */}
      {show("SEO") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SEO.DAT
        </p>
        <BilingualGroup
          fa="Meta title"
          en="Meta title"
          faNode={
            <>
              <Input value={metaTitleFa} onChange={(e) => setMetaTitleFa(e.target.value)} dir="rtl" />
              <CharMeter value={metaTitleFa} max={CAPS.metaTitle} />
            </>
          }
          enNode={
            <>
              <Input value={metaTitleEn} onChange={(e) => setMetaTitleEn(e.target.value)} dir="ltr" />
              <CharMeter value={metaTitleEn} max={CAPS.metaTitle} />
            </>
          }
        />
        <BilingualGroup
          fa="Meta description"
          en="Meta description"
          faNode={
            <>
              <Textarea
                value={metaDescriptionFa}
                onChange={(e) => setMetaDescriptionFa(e.target.value)}
                dir="rtl"
                rows={2}
              />
              <CharMeter value={metaDescriptionFa} max={CAPS.metaDescription} />
            </>
          }
          enNode={
            <>
              <Textarea
                value={metaDescriptionEn}
                onChange={(e) => setMetaDescriptionEn(e.target.value)}
                dir="ltr"
                rows={2}
              />
              <CharMeter value={metaDescriptionEn} max={CAPS.metaDescription} />
            </>
          }
        />
      </section>
      )}

      {/* ---- actions ---- */}
      <div className="flex items-center gap-3 surface-raised p-4">
        <Button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="min-h-[40px] border-2 border-ink bg-ink font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Save className="mr-2 h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/admin/content")}
          className="min-h-[40px] surface-raised-sm font-mono text-xs font-bold uppercase tracking-widest"
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/products/{product.slug}/edit
        </span>
      </div>
    </div>
  );
}
