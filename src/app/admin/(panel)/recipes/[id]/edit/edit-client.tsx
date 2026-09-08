"use client";

/**
 * /admin/recipes/[id]/edit client (B3 + Delete Variation)
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PencilLine, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import type { AuthorOption } from "@/lib/repositories/users";

type VariationLite = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  published: boolean;
  isPro: boolean;
  formulaCount: number;
};

export type RecipeEditData = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  storyFaText: string;
  storyEnText: string;
  image: string;
  difficulty: string;
  prepMin: number;
  cookMin: number;
  featured: boolean;
  published: boolean;
  isPro: boolean;
  authorId: string | null;
  verticalId: string;
  category: string | null;
  tagSlugs: string[];
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  variations: VariationLite[];
};

function authorLabel(a: AuthorOption): string {
  return `${a.name || a.email.split("@")[0]}${a.title ? ` · ${a.title}` : ""} (@${a.slug})`;
}

type TagOption = { id: string; slug: string; nameFa: string; nameEn: string };
type VerticalOption = { id: string; nameFa: string; nameEn: string };

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        {label}
      </span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </label>
  );
}

function BilingualGroup({
  fa,
  en,
  faNode,
  enNode,
}: {
  fa: string;
  en: string;
  faNode: React.ReactNode;
  enNode: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label={`${fa} (FA)`}>{faNode}</Field>
      <Field label={`${en} (EN)`}>{enNode}</Field>
    </div>
  );
}

export function RecipeEditClient({
  recipe,
  authors,
  verticals,
  tags,
}: {
  recipe: RecipeEditData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [authorId, setAuthorId] = useState(recipe.authorId ?? "");
  const [titleFa, setTitleFa] = useState(recipe.titleFa);
  const [titleEn, setTitleEn] = useState(recipe.titleEn);
  const [descriptionFa, setDescriptionFa] = useState(recipe.descriptionFa);
  const [descriptionEn, setDescriptionEn] = useState(recipe.descriptionEn);
  const [storyFa, setStoryFa] = useState(recipe.storyFaText);
  const [storyEn, setStoryEn] = useState(recipe.storyEnText);
  const [image, setImage] = useState(recipe.image);
  const [difficulty, setDifficulty] = useState(recipe.difficulty);
  const [prepMin, setPrepMin] = useState(String(recipe.prepMin));
  const [cookMin, setCookMin] = useState(String(recipe.cookMin));
  const [featured, setFeatured] = useState(recipe.featured);
  const [published, setPublished] = useState(recipe.published);
  const [isPro, setIsPro] = useState(recipe.isPro);
  const [verticalId, setVerticalId] = useState(recipe.verticalId);
  const [category, setCategory] = useState(recipe.category ?? "");
  const [selectedTags, setSelectedTags] = useState<Set<string>>(
    new Set(recipe.tagSlugs),
  );
  const [metaTitleFa, setMetaTitleFa] = useState(recipe.metaTitleFa ?? "");
  const [metaTitleEn, setMetaTitleEn] = useState(recipe.metaTitleEn ?? "");
  const [metaDescriptionFa, setMetaDescriptionFa] = useState(
    recipe.metaDescriptionFa ?? "",
  );
  const [metaDescriptionEn, setMetaDescriptionEn] = useState(
    recipe.metaDescriptionEn ?? "",
  );

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ titleFa?: string; titleEn?: string }>({});

  const [newVarFa, setNewVarFa] = useState("");
  const [newVarEn, setNewVarEn] = useState("");
  const [creating, setCreating] = useState(false);

  function toggleTag(slug: string) {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function validate(): boolean {
    const e: { titleFa?: string; titleEn?: string } = {};
    if (titleFa.trim().length < 2) e.titleFa = "required (min 2 chars)";
    if (titleEn.trim().length < 2) e.titleEn = "required (min 2 chars)";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSave() {
    if (saving) return;
    if (!validate()) {
      toast({
        title: "Validation failed",
        description: "Both titles are required (min 2 chars).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/recipes/${encodeURIComponent(recipe.slug)}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleFa: titleFa.trim(),
          titleEn: titleEn.trim(),
          descriptionFa,
          descriptionEn,
          storyFa,
          storyEn,
          image,
          difficulty,
          prepMin: Number(prepMin) || 0,
          cookMin: Number(cookMin) || 0,
          featured,
          published,
          isPro,
          authorId: authorId || null,
          verticalId,
          category: category.trim() || null,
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
        description: `${recipe.slug} updated — public pages revalidated.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Save failed",
        description:
          err instanceof Error && err.message === "forbidden"
            ? "Your role cannot edit recipes."
            : "The recipe was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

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
    <div className="space-y-6">
      {/* ---- basics ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BASICS.SYS
        </p>
        <BilingualGroup
          fa="Title"
          en="Title"
          faNode={
            <>
              <Input
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                dir="rtl"
                required
                aria-invalid={Boolean(errors.titleFa)}
              />
              {errors.titleFa && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.titleFa}</span>
              )}
            </>
          }
          enNode={
            <>
              <Input
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                dir="ltr"
                required
                aria-invalid={Boolean(errors.titleEn)}
              />
              {errors.titleEn && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.titleEn}</span>
              )}
            </>
          }
        />
        <BilingualGroup
          fa="Description"
          en="Description"
          faNode={
            <Textarea
              value={descriptionFa}
              onChange={(e) => setDescriptionFa(e.target.value)}
              dir="rtl"
              rows={3}
            />
          }
          enNode={
            <Textarea
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              dir="ltr"
              rows={3}
            />
          }
        />
        <BilingualGroup
          fa="Story"
          en="Story"
          faNode={
            <Textarea
              value={storyFa}
              onChange={(e) => setStoryFa(e.target.value)}
              dir="rtl"
              rows={6}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new story paragraph"
            />
          }
          enNode={
            <Textarea
              value={storyEn}
              onChange={(e) => setStoryEn(e.target.value)}
              dir="ltr"
              rows={6}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new story paragraph"
            />
          }
        />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Image URL" hint="URL input — upload lands later">
            <Input value={image} onChange={(e) => setImage(e.target.value)} dir="ltr" placeholder="/img/…" />
          </Field>
          <Field label="Difficulty">
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger dir="ltr">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="advanced">Advanced</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Vertical">
            <Select value={verticalId} onValueChange={setVerticalId}>
              <SelectTrigger dir="ltr">
                <SelectValue placeholder="select vertical" />
              </SelectTrigger>
              <SelectContent>
                {verticals.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nameEn} / {v.nameFa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Prep (min)">
            <Input
              type="number"
              min={0}
              value={prepMin}
              onChange={(e) => setPrepMin(e.target.value)}
              dir="ltr"
            />
          </Field>
          <Field label="Cook (min)">
            <Input
              type="number"
              min={0}
              value={cookMin}
              onChange={(e) => setCookMin(e.target.value)}
              dir="ltr"
            />
          </Field>
          <Field label="Category" hint="raw taxonomy string — hierarchical links later">
            <Input value={category} onChange={(e) => setCategory(e.target.value)} dir="ltr" />
          </Field>
        </div>
      </section>

      {/* ---- state ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          STATE.SYS
        </p>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
          <label className="flex items-center gap-3">
            <Switch checked={published} onCheckedChange={setPublished} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Published</span>
          </label>
          <label className="flex items-center gap-3">
            <Switch checked={featured} onCheckedChange={setFeatured} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Featured</span>
          </label>
          <label className="flex items-center gap-3">
            <Switch checked={isPro} onCheckedChange={setIsPro} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">BYTE CLUB (pro)</span>
          </label>
          <span className="font-mono text-[10px] text-ink-soft">
            slug (fixed): <span dir="ltr">{recipe.slug}</span>
          </span>
        </div>
      </section>

      {/* ---- author ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          AUTHOR.SYS
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Author
            </span>
            <Select value={authorId || "none"} onValueChange={(v) => setAuthorId(v === "none" ? "" : v)}>
              <SelectTrigger dir="ltr">
                <SelectValue placeholder="select author" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— none (unattributed) —</SelectItem>
                {authors.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {authorLabel(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="block font-mono text-[9px] text-ink-soft">
              panel users with a public profile slug (manage in /admin/users)
            </span>
          </label>
        </div>
      </section>

      {/* ---- tags ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- variations ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          VARIATIONS.SYS ({recipe.variations.length})
        </p>
        {recipe.variations.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no variations yet — add the first one below
          </p>
        ) : (
          <ul className="mb-4 divide-y-2 divide-line border-2 border-line">
            {recipe.variations.map((v) => (
              <li key={v.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span dir="rtl" className="truncate text-sm font-semibold">
                    {v.nameFa}
                  </span>
                  <span dir="ltr" className="truncate font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                    {v.slug} · {v.formulaCount} formula rows
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
                    v.published ? "bg-leaf text-ink" : "bg-mustard text-ink",
                  )}
                >
                  {v.published ? "Published" : "Draft"}
                </span>
                {v.isPro && (
                  <span className="shrink-0 border border-ink px-1 font-mono text-[8px] font-bold uppercase text-brand-deep">
                    PRO
                  </span>
                )}
                <Button
                  asChild
                  variant="outline"
                  className="min-h-[32px] shrink-0 border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm"
                >
                  <a href={`/admin/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(v.slug)}/edit`}>
                    <PencilLine className="mr-1 h-3 w-3" aria-hidden /> Edit
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDeleteVariation(v.slug, v.nameFa)}
                  disabled={recipe.variations.length <= 1}
                  className="min-h-[32px] shrink-0 border-2 border-brand bg-brand font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-brand-deep disabled:opacity-50 disabled:cursor-not-allowed"
                  title={recipe.variations.length <= 1 ? "Cannot delete the last variation" : "Delete variation"}
                >
                  <Trash2 className="mr-1 h-3 w-3" aria-hidden /> Del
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
            onClick={onAddVariation}
            disabled={creating}
            className="min-h-[36px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            {creating ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />}
            Add variation
          </Button>
        </div>
      </section>

      {/* ---- SEO ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SEO.DAT
        </p>
        <BilingualGroup
          fa="Meta title"
          en="Meta title"
          faNode={<Input value={metaTitleFa} onChange={(e) => setMetaTitleFa(e.target.value)} dir="rtl" />}
          enNode={<Input value={metaTitleEn} onChange={(e) => setMetaTitleEn(e.target.value)} dir="ltr" />}
        />
        <BilingualGroup
          fa="Meta description"
          en="Meta description"
          faNode={
            <Textarea
              value={metaDescriptionFa}
              onChange={(e) => setMetaDescriptionFa(e.target.value)}
              dir="rtl"
              rows={2}
            />
          }
          enNode={
            <Textarea
              value={metaDescriptionEn}
              onChange={(e) => setMetaDescriptionEn(e.target.value)}
              dir="ltr"
              rows={2}
            />
          }
        />
      </section>

      {/* ---- actions ---- */}
      <div className="flex items-center gap-3 border-2 border-ink bg-surface p-4 shadow-hard">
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
          className="min-h-[40px] border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm"
        >
          Cancel
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/recipes/{recipe.slug}/edit
        </span>
      </div>
    </div>
  );
}