"use client";

/**
 * PHASE 3A — partner recipe form (create + owner-edit share it).
 * Create: POST /api/partner/recipes → approvalStatus=pending.
 * Edit:   PUT  /api/partner/recipes/[id] → reverts to pending.
 * Minimal editorial surface: titles, world, description, image, meta.
 * (The full B3 bread-builder stays a BYTE-editor tool; partner recipes
 * start variation-less and render safely on the public family page.)
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type VerticalOpt = { id: string; nameFa: string; nameEn: string };

export type PartnerRecipeDraft = {
  id: string;
  titleFa: string;
  titleEn: string;
  verticalId: string;
  descriptionFa: string;
  descriptionEn: string;
  image: string;
  category: string | null;
  difficulty: string;
  prepMin: number;
  cookMin: number;
  approvalStatus: string;
};

export function PartnerRecipeForm({
  verticals,
  recipe,
}: {
  verticals: VerticalOpt[];
  recipe?: PartnerRecipeDraft;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [titleFa, setTitleFa] = useState(recipe?.titleFa ?? "");
  const [titleEn, setTitleEn] = useState(recipe?.titleEn ?? "");
  const [verticalId, setVerticalId] = useState(recipe?.verticalId ?? verticals[0]?.id ?? "");
  const [descriptionFa, setDescriptionFa] = useState(recipe?.descriptionFa ?? "");
  const [descriptionEn, setDescriptionEn] = useState(recipe?.descriptionEn ?? "");
  const [image, setImage] = useState(recipe?.image ?? "");
  const [category, setCategory] = useState(recipe?.category ?? "");
  const [difficulty, setDifficulty] = useState(recipe?.difficulty ?? "easy");
  const [prepMin, setPrepMin] = useState(String(recipe?.prepMin ?? 0));
  const [cookMin, setCookMin] = useState(String(recipe?.cookMin ?? 0));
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
        titleFa,
        titleEn,
        verticalId,
        descriptionFa,
        descriptionEn,
        image: image || null,
        category: category || null,
        difficulty,
        prepMin: Math.max(0, Math.round(Number(prepMin) || 0)),
        cookMin: Math.max(0, Math.round(Number(cookMin) || 0)),
      };
      const res = recipe
        ? await fetch(`/api/partner/recipes/${recipe.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/partner/recipes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      if (res.ok) {
        toast({ title: "Recipe submitted for review", description: "دستور در انتظار بررسی ثبت شد." });
        router.push("/partner");
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          title: "Save failed",
          description: data.error === "invalid_vertical" ? "Pick a valid world." : "Try again.",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";
  const difficulties = ["easy", "medium", "advanced"] as const;
  const diffFa: Record<string, string> = { easy: "آسان", medium: "متوسط", advanced: "حرفه‌ای" };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {recipe ? "// PARTNER.RECIPE.EDIT" : "// PARTNER.RECIPE.NEW"}
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-2xl font-bold">
        {recipe ? `ویرایش «${recipe.titleFa}»` : "ثبت دستور جدید"}
      </h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        save → approvalStatus: pending → admin review
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4 border-2 border-ink bg-surface p-6 shadow-hard">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pr-fa" className="font-mono text-xs uppercase tracking-wider">عنوان (FA) <span className="text-brand">*</span></Label>
            <Input id="pr-fa" dir="rtl" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required minLength={2} maxLength={120} className={cn(inputCls, "text-right")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-en" className="font-mono text-xs uppercase tracking-wider">Title (EN) <span className="text-brand">*</span></Label>
            <Input id="pr-en" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} required minLength={2} maxLength={120} className={cn(inputCls, "font-mono")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="font-mono text-xs uppercase tracking-wider">دنیا · world <span className="text-brand">*</span></Label>
          <div className="flex flex-wrap gap-1.5">
            {verticals.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVerticalId(v.id)}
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
            <Label htmlFor="pr-desc-fa" className="font-mono text-xs uppercase tracking-wider">توضیح (FA)</Label>
            <Textarea id="pr-desc-fa" dir="rtl" value={descriptionFa} onChange={(e) => setDescriptionFa(e.target.value)} maxLength={2000} className="min-h-[80px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-desc-en" className="font-mono text-xs uppercase tracking-wider">Description (EN)</Label>
            <Textarea id="pr-desc-en" value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} maxLength={2000} className="min-h-[80px] border-2 border-ink bg-cream text-sm" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pr-cat" className="font-mono text-xs uppercase tracking-wider">دسته · category</Label>
            <Input id="pr-cat" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={80} className={cn(inputCls, "font-mono")} />
          </div>
          <div className="space-y-1.5">
            <Label className="font-mono text-xs uppercase tracking-wider">سطح · difficulty</Label>
            <div className="flex flex-wrap gap-1.5">
              {difficulties.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  aria-pressed={difficulty === d}
                  className={cn(
                    "min-h-[32px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                    difficulty === d
                      ? "border-ink bg-ink text-cream"
                      : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
                  )}
                >
                  {d} · {diffFa[d]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pr-prep" className="font-mono text-xs uppercase tracking-wider">آماده‌سازی (دقیقه) · prep min</Label>
            <Input id="pr-prep" inputMode="numeric" value={prepMin} onChange={(e) => setPrepMin(e.target.value)} className={cn(inputCls, "font-mono")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-cook" className="font-mono text-xs uppercase tracking-wider">پخت (دقیقه) · cook min</Label>
            <Input id="pr-cook" inputMode="numeric" value={cookMin} onChange={(e) => setCookMin(e.target.value)} className={cn(inputCls, "font-mono")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pr-img" className="font-mono text-xs uppercase tracking-wider">تصویر · image (jpg/png/webp ≤ 5MB)</Label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" disabled={uploading}
              onClick={() => document.getElementById("pr-img-file")?.click()}
              className="min-h-[38px] border-2 border-ink bg-cream px-3 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
              {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
              upload
            </Button>
            <input id="pr-img-file" type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadImage(file);
                e.target.value = "";
              }} />
            {image ? <span dir="ltr" className="font-mono text-[10px] text-leaf-deep">{image}</span> : <span className="font-mono text-[10px] text-ink-soft">optional</span>}
          </div>
        </div>

        <Button
          type="submit"
          disabled={busy || titleFa.trim().length < 2 || titleEn.trim().length < 2 || !verticalId}
          className="min-h-[42px] w-full border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : recipe ? "ذخیره و ارسال برای بررسی · Save & resubmit" : "ثبت برای بررسی · Submit for review"}
        </Button>
      </form>
    </div>
  );
}
