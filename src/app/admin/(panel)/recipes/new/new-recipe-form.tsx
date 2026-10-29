"use client";
import { SecondaryVerticalPicker } from "@/components/recipe/secondary-vertical-picker";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * /admin/recipes/new (R4b-1) — minimal quick-create: bilingual title +
 * world + optional slug (live slug-check). Creates a DRAFT recipe and
 * jumps straight into the 4-tab editor. I2 — verticals arrive as a SERVER
 * prop so influencers can create without the panel-only registries feed.
 */
export function NewRecipeForm({
  verticals,
}: {
  verticals: { id: string; nameFa: string; nameEn: string }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [titleFa, setTitleFa] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{ taken: boolean; suggestion: string } | null>(null);
  const [verticalId, setVerticalId] = useState(verticals[0]?.id ?? "");
  const [servings, setServings] = useState("4");
  const [showFormulaCalculator, setShowFormulaCalculator] = useState(true);
  const [secondaryVerticalIds, setSecondaryVerticalIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // live uniqueness check (debounced)
  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/admin/recipes/slug-check?slug=${encodeURIComponent(slug)}&titleEn=${encodeURIComponent(titleEn)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (!controller.signal.aborted && d) setSlugState(d); })
        .catch(() => undefined);
    }, 350);
    return () => { clearTimeout(t); controller.abort(); };
  }, [slug, titleEn]);

  const canCreate = useMemo(
    () => titleFa.trim().length >= 2 && titleEn.trim().length >= 2 && !!verticalId && !!slug && !slugState?.taken,
    [titleFa, titleEn, verticalId, slug, slugState],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleFa, titleEn, verticalId, slug, servings: Number(servings), showFormulaCalculator, secondaryVerticalIds: secondaryVerticalIds.filter((id) => id !== verticalId) }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (res.status === 201 && data.id) {
        toast({ title: "Draft created", description: "Opening the editor…" });
        router.push(`/admin/recipes/${data.id}`);
      } else if (data.error === "slug_taken") {
        toast({ title: "Slug taken", description: "Pick another slug.", variant: "destructive" });
      } else {
        toast({ title: "Create failed", variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">New recipe</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          starts as a private draft — publish happens inside the editor
        </p>
      </div>
      <form onSubmit={onSubmit} className="kb-aware space-y-4 surface-raised p-6" aria-label="Create recipe">
        <div className="space-y-1.5">
          <Label htmlFor="nr-fa" className="font-mono text-xs uppercase tracking-wider">
            عنوان فارسی <span className="text-brand">*</span>
          </Label>
          <Input id="nr-fa" dir="rtl" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required minLength={2} maxLength={120}
            className="h-10 border-2 border-ink bg-cream text-right text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-en" className="font-mono text-xs uppercase tracking-wider">
            English title <span className="text-brand">*</span>
          </Label>
          <Input id="nr-en" value={titleEn} onChange={(e) => {
            const next = e.target.value;
            setTitleEn(next);
            setSlugState(null);
            if (!slugTouched) {
              const auto = next.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
              setSlug(auto);
            }
          }} required minLength={2} maxLength={120}
            className="h-10 border-2 border-ink bg-cream font-mono text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-slug" className="font-mono text-xs uppercase tracking-wider">
            Slug (/recipes/…) <span className="text-brand">*</span>
          </Label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink-soft">/recipes/</span>
            <Input id="nr-slug" value={slug} onChange={(e) => { setSlugTouched(true); setSlugState(null); setSlug(e.target.value); }} required maxLength={80}
              className="h-10 flex-1 border-2 border-ink bg-cream font-mono text-sm" />
          </div>
          {slugState?.taken && (
            <p role="status" className="border-2 border-brand bg-brand/10 p-1.5 font-mono text-[10px] text-brand-deep">
              taken — free suggestion: <strong>{slugState.suggestion}</strong>
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-vertical" className="font-mono text-xs uppercase tracking-wider">
            World / vertical <span className="text-brand">*</span>
          </Label>
          <Select value={verticalId} onValueChange={setVerticalId}>
            <SelectTrigger id="nr-vertical" className="h-10 w-full border-2 border-ink bg-cream font-mono text-xs uppercase">
              <SelectValue placeholder="pick a world" />
            </SelectTrigger>
            <SelectContent className="border-2 border-ink font-mono text-xs">
              {verticals.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.nameEn} — {v.nameFa}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SecondaryVerticalPicker verticals={verticals} primary={verticalId} value={secondaryVerticalIds} onChange={setSecondaryVerticalIds} />
        <div className="space-y-1.5">
          <Label htmlFor="nr-servings">تعداد سروینگ پیش‌فرض / Default servings</Label>
          <Input id="nr-servings" type="number" min={1} max={9999} step={1} required value={servings} onChange={(e) => setServings(e.target.value)} />
          <p className="text-xs leading-6 text-ink-soft" dir="rtl">در ویرایش هر روایت می‌توان تعداد سروینگ مستقل تعیین کرد.</p>
        </div>
        <div className="flex items-center justify-between gap-4 border-2 border-ink bg-surface-dim p-3">
          <div>
            <p className="text-sm font-bold">نمایش فرمول و ماشین‌حساب / Show formula & calculator</p>
            <p className="mt-1 text-xs leading-5 text-ink-soft">برای دستورهایی مثل سوپ خاموشش کنید؛ فهرست مواد حفظ می‌شود.</p>
          </div>
          <Switch checked={showFormulaCalculator} onCheckedChange={setShowFormulaCalculator} aria-label="Show formula and calculator" />
        </div>
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={!canCreate || busy}
            className="h-10 flex-1 border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create draft → open editor"}
          </Button>
          <Button asChild variant="outline"
            className="h-10 surface-raised-sm font-mono text-xs uppercase">
            <Link href="/admin/recipes">Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
