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

export function NewProductForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{ taken: boolean; suggestion: string } | null>(null);
  const [relatedToolIds, setRelatedToolIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/admin/products/slug-check?slug=${encodeURIComponent(slug)}&nameEn=${encodeURIComponent(nameEn)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (!controller.signal.aborted && d) setSlugState(d); })
        .catch(() => undefined);
    }, 350);
    return () => { clearTimeout(t); controller.abort(); };
  }, [slug, nameEn]);

  const can = useMemo(
    () => nameFa.trim().length >= 2 && nameEn.trim().length >= 2 && !!slug && !slugState?.taken,
    [nameFa, nameEn, slug, slugState],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!can || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa, nameEn, slug, relatedToolIds }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (res.status === 201 && data.id) router.push(`/admin/products/${data.id}`);
      else toast({ title: data.error === "slug_taken" ? "Slug taken" : "Create failed", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4" dir="ltr">
      <AdminPageHeader
        kicker="CREATE.SYS"
        title="New product"
        subtitle="starts as a private draft"
      />
      <Surface variant="raised" asChild className="kb-aware space-y-4 p-6">
      <form onSubmit={onSubmit} aria-label="Create product">
        <div className="space-y-1.5">
          <Label htmlFor="np-fa" className="font-mono text-xs uppercase tracking-wider">نام فارسی *</Label>
          <Input id="np-fa" dir="rtl" value={nameFa} onChange={(e) => setNameFa(e.target.value)} required minLength={2} className="text-right" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="np-en" className="font-mono text-xs uppercase tracking-wider">English name *</Label>
          <Input id="np-en" value={nameEn} onChange={(e) => {
            const next = e.target.value;
            setNameEn(next);
            setSlugState(null);
            if (!slugTouched) setSlug(next.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, ""));
          }} required minLength={2} className="font-mono" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="np-slug" className="font-mono text-xs uppercase tracking-wider">Slug (/shop/…) *</Label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink-soft">/shop/</span>
            <Input id="np-slug" value={slug} onChange={(e) => { setSlugTouched(true); setSlugState(null); setSlug(e.target.value); }} required className="flex-1 font-mono" />
          </div>
          {slugState?.taken && (
            <p role="status" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-[10px] text-brand-deep">taken — suggestion: <strong>{slugState.suggestion}</strong></p>
          )}
        </div>
        <Surface variant="inset" className="p-3" dir="rtl">
          <RelatedToolsChecklist
            value={relatedToolIds}
            onChange={setRelatedToolIds}
            compact
          />
        </Surface>
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={!can || busy} className="flex-1">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create draft → open editor"}
          </Button>
          <Button asChild variant="neutral">
            <Link href="/admin/products">Cancel</Link>
          </Button>
        </div>
      </form>
      </Surface>
    </div>
  );
}
