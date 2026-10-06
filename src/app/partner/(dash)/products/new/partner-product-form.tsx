"use client";

/**
 * PHASE 3A — partner product form (create + owner-edit share it).
 * Create: POST /api/partner/products → approvalStatus=pending.
 * Edit:   PUT  /api/partner/products/[id] → reverts to pending.
 * Save success routes back to /partner with the review toast.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type VerticalOpt = { id: string; nameFa: string; nameEn: string };

export type PartnerProductDraft = {
  id: string;
  nameFa: string;
  nameEn: string;
  slug: string;
  blurbFa: string | null;
  blurbEn: string | null;
  priceFa: string | null;
  priceEn: string | null;
  image: string | null;
  verticalId: string | null;
  category: string | null;
  inStock: boolean;
  sku: string | null;
  approvalStatus: string;
};

export function PartnerProductForm({
  verticals,
  product,
}: {
  verticals: VerticalOpt[];
  product?: PartnerProductDraft;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [nameFa, setNameFa] = useState(product?.nameFa ?? "");
  const [nameEn, setNameEn] = useState(product?.nameEn ?? "");
  const [blurbFa, setBlurbFa] = useState(product?.blurbFa ?? "");
  const [blurbEn, setBlurbEn] = useState(product?.blurbEn ?? "");
  const [priceFa, setPriceFa] = useState(product?.priceFa ?? "");
  const [priceEn, setPriceEn] = useState(product?.priceEn ?? "");
  const [image, setImage] = useState(product?.image ?? "");
  const [verticalId, setVerticalId] = useState(product?.verticalId ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [inStock, setInStock] = useState(product?.inStock ?? true);
  const [sku, setSku] = useState(product?.sku ?? "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function uploadImage(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/partner/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setImage(data.url);
        toast({ title: "Image uploaded · تصویر آپلود شد" });
      } else {
        toast({ title: "Upload failed", description: data.error ?? "", variant: "destructive" });
      }
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const payload = {
        nameFa,
        nameEn,
        blurbFa,
        blurbEn,
        priceFa: priceFa || null,
        priceEn: priceEn || null,
        image: image || null,
        verticalId: verticalId || null,
        category: category || null,
        inStock,
        sku: sku || null,
      };
      const res = product
        ? await fetch(`/api/partner/products/${product.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/partner/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      if (res.ok) {
        toast({ title: "Product submitted for review", description: "محصول در انتظار بررسی ثبت شد." });
        router.push("/partner");
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          title: "Save failed",
          description:
            data.error === "slug_taken" ? "Slug taken." : data.error === "sku_taken" ? "SKU taken." : "Try again.",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {product ? "// PARTNER.PRODUCT.EDIT" : "// PARTNER.PRODUCT.NEW"}
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-2xl font-bold">
        {product ? `ویرایش «${product.nameFa}»` : "ثبت محصول جدید"}
      </h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        save → approvalStatus: pending → admin review
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4 border-2 border-ink bg-surface p-6 shadow-hard">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pp-fa" className="font-mono text-xs uppercase tracking-wider">نام محصول (FA) <span className="text-brand">*</span></Label>
            <Input id="pp-fa" dir="rtl" value={nameFa} onChange={(e) => setNameFa(e.target.value)} required className={cn(inputCls, "text-right")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-en" className="font-mono text-xs uppercase tracking-wider">Product name (EN) <span className="text-brand">*</span></Label>
            <Input id="pp-en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required className={cn(inputCls, "font-mono")} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pp-blurb-fa" className="font-mono text-xs uppercase tracking-wider">توضیح (FA)</Label>
            <Textarea id="pp-blurb-fa" dir="rtl" value={blurbFa} onChange={(e) => setBlurbFa(e.target.value)} maxLength={1000} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-blurb-en" className="font-mono text-xs uppercase tracking-wider">Blurb (EN)</Label>
            <Textarea id="pp-blurb-en" value={blurbEn} onChange={(e) => setBlurbEn(e.target.value)} maxLength={1000} className="min-h-[70px] border-2 border-ink bg-cream text-sm" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pp-price-fa" className="font-mono text-xs uppercase tracking-wider">قیمت (FA)</Label>
            <Input id="pp-price-fa" dir="rtl" value={priceFa} onChange={(e) => setPriceFa(e.target.value)} maxLength={50} placeholder="۲۵۰٬۰۰۰ تومان" className={cn(inputCls, "text-right")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-price-en" className="font-mono text-xs uppercase tracking-wider">Price (EN)</Label>
            <Input id="pp-price-en" value={priceEn} onChange={(e) => setPriceEn(e.target.value)} maxLength={50} placeholder="250,000 IRR" className={cn(inputCls, "font-mono")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="font-mono text-xs uppercase tracking-wider">دنیا · vertical</Label>
          <div className="flex flex-wrap gap-1.5">
            {verticals.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVerticalId(verticalId === v.id ? "" : v.id)}
                aria-pressed={verticalId === v.id}
                className={cn(
                  "min-h-[32px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                  verticalId === v.id
                    ? "border-ink bg-ink text-cream"
                    : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
                )}
              >
                {v.nameEn} · {v.nameFa}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pp-cat" className="font-mono text-xs uppercase tracking-wider">دسته · category</Label>
            <Input id="pp-cat" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={80} className={cn(inputCls, "font-mono")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-sku" className="font-mono text-xs uppercase tracking-wider">SKU</Label>
            <Input id="pp-sku" value={sku} onChange={(e) => setSku(e.target.value)} maxLength={80} className={cn(inputCls, "font-mono")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pp-img" className="font-mono text-xs uppercase tracking-wider">تصویر · image (jpg/png/webp ≤ 5MB)</Label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" disabled={uploading}
              onClick={() => document.getElementById("pp-img-file")?.click()}
              className="min-h-[38px] border-2 border-ink bg-cream px-3 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
              {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
              upload
            </Button>
            <input id="pp-img-file" type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadImage(file);
                e.target.value = "";
              }} />
            {image ? <span dir="ltr" className="font-mono text-[10px] text-leaf-deep">{image}</span> : <span className="font-mono text-[10px] text-ink-soft">optional</span>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Switch id="pp-stock" checked={inStock} onCheckedChange={setInStock} className="data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input" />
          <Label htmlFor="pp-stock" className="font-mono text-xs uppercase tracking-wider">
            موجود در انبار · in stock
          </Label>
        </div>

        <Button
          type="submit"
          disabled={busy || nameFa.trim().length < 1 || nameEn.trim().length < 1}
          className="min-h-[42px] w-full border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : product ? "ذخیره و ارسال برای بررسی · Save & resubmit" : "ثبت برای بررسی · Submit for review"}
        </Button>
      </form>
    </div>
  );
}
