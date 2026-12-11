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
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";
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
  const [relatedToolIds, setRelatedToolIds] = useState<string[]>([]);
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
        body: JSON.stringify({ titleFa, titleEn, verticalId, slug, servings: Number(servings), showFormulaCalculator, secondaryVerticalIds: secondaryVerticalIds.filter((id) => id !== verticalId), relatedToolIds }),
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
      <AdminPageHeader
        kicker="CREATE.SYS"
        title="New recipe"
        subtitle="starts as a private draft — publish happens inside the editor"
      />
      <Surface variant="raised" asChild className="kb-aware space-y-4 p-6">
      <form onSubmit={onSubmit} aria-label="Create recipe">
        <div className="space-y-1.5">
          <Label htmlFor="nr-fa" className="font-mono text-xs uppercase tracking-wider">
            عنوان فارسی <span className="text-brand-deep">*</span>
          </Label>
          <Input id="nr-fa" dir="rtl" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required minLength={2} maxLength={120}
            className="text-right" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-en" className="font-mono text-xs uppercase tracking-wider">
            English title <span className="text-brand-deep">*</span>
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
            className="font-mono" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-slug" className="font-mono text-xs uppercase tracking-wider">
            Slug (/recipes/…) <span className="text-brand-deep">*</span>
          </Label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink-soft">/recipes/</span>
            <Input id="nr-slug" value={slug} onChange={(e) => { setSlugTouched(true); setSlugState(null); setSlug(e.target.value); }} required maxLength={80}
              className="flex-1 font-mono" />
          </div>
          {slugState?.taken && (
            <p role="status" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-[10px] text-brand-deep">
              taken — free suggestion: <strong>{slugState.suggestion}</strong>
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nr-vertical" className="font-mono text-xs uppercase tracking-wider">
            World / vertical <span className="text-brand-deep">*</span>
          </Label>
          <Select value={verticalId} onValueChange={setVerticalId}>
            <SelectTrigger id="nr-vertical" className="w-full font-mono text-xs uppercase">
              <SelectValue placeholder="pick a world" />
            </SelectTrigger>
            <SelectContent className="font-mono text-xs">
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
          <Input id="nr-servings" type="number" min={1} max={9999} step={1} required value={servings} onChange={(e) => setServings(e.target.value)} data-number-locale="latin" />
          <p className="text-xs leading-6 text-ink-soft" dir="rtl">در ویرایش هر روایت می‌توان تعداد سروینگ مستقل تعیین کرد.</p>
        </div>
        <Surface variant="inset" asChild className="flex cursor-pointer items-center justify-between gap-4 p-3">
          <label>
            <div className="min-w-0">
              <p className="text-sm font-bold">نمایش فرمول و ماشین‌حساب / Show formula & calculator</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">برای دستورهایی مثل سوپ خاموشش کنید؛ فهرست مواد حفظ می‌شود.</p>
            </div>
            <Switch checked={showFormulaCalculator} onCheckedChange={setShowFormulaCalculator} aria-label="Show formula and calculator" />
          </label>
        </Surface>
        <Surface variant="inset" className="p-3" dir="rtl">
          <RelatedToolsChecklist
            value={relatedToolIds}
            onChange={setRelatedToolIds}
            verticalId={verticalId}
            compact
          />
        </Surface>
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={!canCreate || busy} className="flex-1">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create draft → open editor"}
          </Button>
          <Button asChild variant="neutral">
            <Link href="/admin/recipes">Cancel</Link>
          </Button>
        </div>
      </form>
      </Surface>
    </div>
  );
}
