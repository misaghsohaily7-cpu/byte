"use client";

/**
 * PHASE 3A — partner application form (bilingual retro).
 * Login is enforced server-side; slug auto-suggests from the business
 * name (editable + live-taken feedback via the POST 409), verticals are
 * multi-select chips (article-tags pattern), logo uploads through
 * /api/partner/upload into public/partners/.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { getVerticals } from "@/data/client";

export function PartnerApplyForm({ userName }: { userName: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const verticals = useMemo(() => {
    try {
      return getVerticals();
    } catch {
      return [];
    }
  }, []);

  const [businessName, setBusinessName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [bioFa, setBioFa] = useState("");
  const [bioEn, setBioEn] = useState("");
  const [storyFa, setStoryFa] = useState("");
  const [storyEn, setStoryEn] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const canSubmit = businessName.trim().length >= 2 && !busy;

  // slug auto-gen from the business name until the applicant edits it
  const autoSlug = (value: string) => {
    if (slugTouched) return;
    setSlug(
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/[\s_]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, ""),
    );
  };

  function toggleVertical(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));
  }

  async function uploadLogo(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/partner/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setLogoUrl(data.url);
        toast({ title: "Logo uploaded · لوگو آپلود شد" });
      } else {
        toast({ title: "Upload failed", description: data.error ?? "", variant: "destructive" });
      }
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      const res = await fetch("/api/partner/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          slug: slug || undefined,
          bioFa: bioFa || null,
          bioEn: bioEn || null,
          storyFa: storyFa || null,
          storyEn: storyEn || null,
          website: website || null,
          instagram: instagram || null,
          logoUrl: logoUrl || null,
          verticalIds: picked,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; slug?: string };
      if (res.status === 201) {
        toast({ title: "Application submitted", description: "در انتظار بررسی — under review." });
        router.push("/partner");
      } else if (res.status === 409 && data.error === "already_partner") {
        toast({ title: "You already have a partner profile", description: "رفتن به داشبورد…" });
        router.push("/partner");
      } else {
        toast({
          title: "Submit failed",
          description: data.error === "slug_taken" ? "Slug taken — pick another." : "Try again.",
          variant: "destructive",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {"// PARTNER.APPLY"}
      </p>
      <h1 className="mt-1 font-display text-3xl font-bold">
        همکاری با بایت <span className="font-mono text-sm uppercase tracking-widest text-ink-soft">· partner application</span>
      </h1>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        {userName ? `signed in as ${userName} — ` : ""}submit → admin review → approved partners sell on BYTE
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-5 border-2 border-ink bg-surface p-6 shadow-hard">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pa-name" className="font-mono text-xs uppercase tracking-wider">
              نام برند (FA) <span className="text-brand">*</span>
            </Label>
            <Input
              id="pa-name"
              dir="rtl"
              value={businessName}
              onChange={(e) => {
                setBusinessName(e.target.value);
              }}
              required
              minLength={2}
              maxLength={120}
              placeholder="مثلاً: نان‌خانه سنتی"
              className="h-10 border-2 border-ink bg-cream text-right text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-name-en" className="font-mono text-xs uppercase tracking-wider">
              Business name (EN) <span className="text-brand">*</span>
            </Label>
            <Input
              id="pa-name-en"
              value={businessName}
              onChange={(e) => {
                setBusinessName(e.target.value);
                autoSlug(e.target.value);
              }}
              required
              minLength={2}
              maxLength={120}
              placeholder="e.g. Traditional Bakehouse"
              className="h-10 border-2 border-ink bg-cream font-mono text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pa-slug" className="font-mono text-xs uppercase tracking-wider">
            Slug (/partners/…)
          </Label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink-soft">/partners/</span>
            <Input
              id="pa-slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              maxLength={80}
              className="h-10 flex-1 border-2 border-ink bg-cream font-mono text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="font-mono text-xs uppercase tracking-wider">دنیاها · verticals (chips)</Label>
          <div className="flex flex-wrap gap-1.5">
            {verticals.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => toggleVertical(v.id)}
                aria-pressed={picked.includes(v.id)}
                className={cn(
                  "min-h-[34px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                  picked.includes(v.id)
                    ? "border-ink bg-ink text-cream"
                    : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
                )}
              >
                {v.name_en} · {v.name_fa}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pa-bio-fa" className="font-mono text-xs uppercase tracking-wider">معرفی کوتاه (FA)</Label>
            <Textarea id="pa-bio-fa" dir="rtl" value={bioFa} onChange={(e) => setBioFa(e.target.value)} maxLength={500}
              className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-bio-en" className="font-mono text-xs uppercase tracking-wider">Short bio (EN)</Label>
            <Textarea id="pa-bio-en" value={bioEn} onChange={(e) => setBioEn(e.target.value)} maxLength={500}
              className="min-h-[70px] border-2 border-ink bg-cream text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-story-fa" className="font-mono text-xs uppercase tracking-wider">داستان برند (FA)</Label>
            <Textarea id="pa-story-fa" dir="rtl" value={storyFa} onChange={(e) => setStoryFa(e.target.value)} maxLength={5000}
              className="min-h-[90px] border-2 border-ink bg-cream text-right text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-story-en" className="font-mono text-xs uppercase tracking-wider">Brand story (EN)</Label>
            <Textarea id="pa-story-en" value={storyEn} onChange={(e) => setStoryEn(e.target.value)} maxLength={5000}
              className="min-h-[90px] border-2 border-ink bg-cream text-sm" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pa-web" className="font-mono text-xs uppercase tracking-wider">Website</Label>
            <Input id="pa-web" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200}
              placeholder="https://…" className="h-10 border-2 border-ink bg-cream font-mono text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-ig" className="font-mono text-xs uppercase tracking-wider">Instagram</Label>
            <Input id="pa-ig" value={instagram} onChange={(e) => setInstagram(e.target.value)} maxLength={100}
              placeholder="@handle" className="h-10 border-2 border-ink bg-cream font-mono text-sm" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pa-logo" className="font-mono text-xs uppercase tracking-wider">
            لوگو · logo (jpg/png/webp ≤ 5MB)
          </Label>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={uploading}
              onClick={() => document.getElementById("pa-logo-file")?.click()}
              className="min-h-[38px] border-2 border-ink bg-cream px-3 font-mono text-[10px] font-bold uppercase shadow-hard-sm"
            >
              {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
              upload
            </Button>
            <input
              id="pa-logo-file"
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadLogo(file);
                e.target.value = "";
              }}
            />
            {logoUrl ? (
              <span dir="ltr" className="font-mono text-[10px] text-leaf-deep">{logoUrl}</span>
            ) : (
              <span className="font-mono text-[10px] text-ink-soft">optional — آپلود اختیاری</span>
            )}
          </div>
        </div>

        <Button
          type="submit"
          disabled={!canSubmit}
          className="min-h-[42px] w-full border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "ارسال درخواست · Submit application"}
        </Button>
      </form>
    </div>
  );
}
