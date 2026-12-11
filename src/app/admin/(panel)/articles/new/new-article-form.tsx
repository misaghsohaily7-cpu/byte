"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { RelatedToolsChecklist } from "@/components/admin/related-tools-checklist";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function NewArticleForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [titleFa, setTitleFa] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{ taken: boolean; suggestion: string } | null>(null);
  const [verticalId, setVerticalId] = useState("");
  const [verticals, setVerticals] = useState<{ id: string; nameFa: string; nameEn: string }[]>([]);
  const [relatedToolIds, setRelatedToolIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/registries")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.verticals) {
          setVerticals(d.verticals);
          if (d.verticals.length > 0) setVerticalId((c) => c || d.verticals[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/admin/articles/slug-check?slug=${encodeURIComponent(slug)}&titleEn=${encodeURIComponent(titleEn)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (!controller.signal.aborted && d) setSlugState(d); })
        .catch(() => undefined);
    }, 350);
    return () => { clearTimeout(t); controller.abort(); };
  }, [slug, titleEn]);

  const can = useMemo(
    () => titleFa.trim().length >= 2 && titleEn.trim().length >= 2 && !!verticalId && !!slug && !slugState?.taken,
    [titleFa, titleEn, verticalId, slug, slugState],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!can || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleFa, titleEn, verticalId, slug, relatedToolIds }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (res.status === 201 && data.id) {
        router.push(`/admin/articles/${data.id}`);
      } else {
        toast({ title: data.error === "slug_taken" ? "Slug taken" : "Create failed", variant: "destructive" });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4" dir="ltr">
      <AdminPageHeader
        kicker="CREATE.SYS"
        title="New article"
        subtitle="starts as a private draft"
      />
      <Surface variant="raised" asChild className="kb-aware space-y-4 p-6">
      <form onSubmit={onSubmit} aria-label="Create article">
        <div className="space-y-1.5">
          <Label htmlFor="na-fa" className="font-mono text-xs uppercase tracking-wider">عنوان فارسی *</Label>
          <Input id="na-fa" dir="rtl" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} required minLength={2} className="text-right" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="na-en" className="font-mono text-xs uppercase tracking-wider">English title *</Label>
          <Input id="na-en" value={titleEn} onChange={(e) => {
            const next = e.target.value;
            setTitleEn(next);
            setSlugState(null);
            if (!slugTouched) setSlug(next.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, ""));
          }} required minLength={2} className="font-mono" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="na-slug" className="font-mono text-xs uppercase tracking-wider">Slug (/log/…) *</Label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink-soft">/log/</span>
            <Input id="na-slug" value={slug} onChange={(e) => { setSlugTouched(true); setSlugState(null); setSlug(e.target.value); }} required className="flex-1 font-mono" />
          </div>
          {slugState?.taken && (
            <p role="status" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-[10px] text-brand-deep">
              taken — suggestion: <strong>{slugState.suggestion}</strong>
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="na-vert" className="font-mono text-xs uppercase tracking-wider">World *</Label>
          <Select value={verticalId} onValueChange={setVerticalId}>
            <SelectTrigger id="na-vert" className="w-full font-mono text-xs uppercase"><SelectValue placeholder="pick a world" /></SelectTrigger>
            <SelectContent className="font-mono text-xs">
              {verticals.map((v) => (
                <SelectItem key={v.id} value={v.id}>{v.nameEn} — {v.nameFa}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Surface variant="inset" className="p-3" dir="rtl">
          <RelatedToolsChecklist
            value={relatedToolIds}
            onChange={setRelatedToolIds}
            verticalId={verticalId || null}
            compact
          />
        </Surface>
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={!can || busy} className="flex-1">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create draft → open editor"}
          </Button>
          <Button asChild variant="neutral">
            <Link href="/admin/articles">Cancel</Link>
          </Button>
        </div>
      </form>
      </Surface>
    </div>
  );
}
