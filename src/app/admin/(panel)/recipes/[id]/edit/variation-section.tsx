"use client";

/**
 * variation-section.tsx — the variations manager of the recipe edit client
 * (B3 + Delete Variation; split from edit-client.tsx, Rail 10). The list,
 * the add form, and BOTH round-trips (POST create → navigate to the
 * variation editor; DELETE with the last-variation guard) live here.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PencilLine, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";

import type { VariationLite } from "./edit-shared";

export function VariationSection({
  recipe,
}: {
  recipe: { slug: string; id: string; variations: VariationLite[] };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [newVarFa, setNewVarFa] = useState("");
  const [newVarEn, setNewVarEn] = useState("");
  const [creating, setCreating] = useState(false);

  async function onAddVariation() {
    if (creating) return;
    if (newVarFa.trim().length < 1 || newVarEn.trim().length < 1) {
      toast({
        title: "Name required",
        description: "Give the new variation both FA and EN names.",
        variant: "destructive",
      });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`/api/admin/recipes/${recipe.id}/variations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: newVarFa.trim(), nameEn: newVarEn.trim() }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        slug?: string;
        error?: string;
      };
      if (!res.ok || !payload.slug) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({ title: "Variation created", description: payload.slug });
      router.push(`/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(payload.slug)}/edit`);
    } catch (err) {
      toast({
        title: "Create failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
      setCreating(false);
    }
  }

  async function handleDeleteVariation(variationSlug: string, variationName: string) {
    if (!confirm(`Are you sure you want to delete "${variationName}"? This cannot be undone.`)) {
      return;
    }

    try {
      const res = await fetch(
        `/api/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(variationSlug)}/edit`,
        { method: "DELETE" }
      );

      const payload = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        if (payload.error === "cannot_delete_last_variation") {
          throw new Error("Cannot delete the last variation of a recipe.");
        }
        throw new Error(payload.error ?? String(res.status));
      }

      toast({
        title: "Variation deleted",
        description: `${variationName} removed successfully.`,
      });

      router.refresh();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  }

  return (
    <Surface variant="raised" asChild className="p-4">
      <section data-number-locale="latin">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          VARIATIONS.SYS ({recipe.variations.length})
        </p>
        {recipe.variations.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no variations yet — add the first one below
          </p>
        ) : (
          <ul className="mb-4 divide-y-2 divide-line rounded-base border-2 border-line">
            {recipe.variations.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="rtl" className="truncate text-sm font-semibold">
                    {v.nameFa}
                  </span>
                  <span dir="ltr" className="truncate font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                    {v.slug} · {v.formulaCount} formula rows
                  </span>
                </span>
                <Badge variant={v.published ? "solidLeaf" : "mustard"} size="xs" className="shrink-0 font-mono uppercase tracking-widest">
                  {v.published ? "Published" : "Draft"}
                </Badge>
                {v.isPro && (
                  <Badge variant="brand" size="xs" className="shrink-0 font-mono uppercase">
                    PRO
                  </Badge>
                )}
                <Button asChild variant="outline" size="xs" className="shrink-0 font-mono uppercase tracking-widest">
                  <a href={`/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(v.slug)}/edit`}>
                    <PencilLine className="me-1 h-3 w-3" aria-hidden /> Edit
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  onClick={() => handleDeleteVariation(v.slug, v.nameFa)}
                  disabled={recipe.variations.length <= 1}
                  className="shrink-0 font-mono uppercase tracking-widest"
                  title={recipe.variations.length <= 1 ? "Cannot delete the last variation" : "Delete variation"}
                >
                  <Trash2 className="me-1 h-3 w-3" aria-hidden /> Del
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2 border-t-2 border-dashed border-line pt-3">
          <label className="block space-y-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">New name (FA)</span>
            <Input value={newVarFa} onChange={(e) => setNewVarFa(e.target.value)} dir="rtl" className="h-9 w-44" />
          </label>
          <label className="block space-y-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">New name (EN)</span>
            <Input value={newVarEn} onChange={(e) => setNewVarEn(e.target.value)} dir="ltr" className="h-9 w-44" />
          </label>
          <Button
            type="button"
            variant="ink"
            size="sm"
            onClick={onAddVariation}
            disabled={creating}
            className="gap-1 font-mono text-[10px] uppercase tracking-widest"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
            Add variation
          </Button>
        </div>
      </section>
    </Surface>
  );
}
