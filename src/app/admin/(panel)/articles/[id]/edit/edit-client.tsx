"use client";

/**
 * /admin/articles/[id]/edit client (B2) — simple, utilitarian form.
 * Two-column bilingual field groups (FA | EN), SEO group, tag chips,
 * published/isPro switches. Plain-text body (round-trips to the stored
 * block model server-side). Save → PUT /api/admin/articles/<slug>/edit
 * (requirePanel + zod server-side); Cancel → /admin/content.
 * The slug is displayed but never editable.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { AuthorOption } from "@/lib/repositories/users";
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
import { ImageUpload } from "@/components/admin/image-upload";
/* D2 — field affordances (caps mirror editSchema in /api/admin/articles) */
import { CharMeter, RequiredMark, overCap, CHAR_OVERFLOW_HINT } from "@/components/admin/field-affordances";

const CAPS = {
  title: 160,
  excerpt: 2000,
  metaTitle: 200,
  metaDescription: 400,
} as const;

export type ArticleEditData = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  bodyFaText: string;
  bodyEnText: string;
  cover: string;
  verticalId: string;
  tagSlugs: string[];
  publishDate: string;
  published: boolean;
  // U — shell publish badge state (read-only here; publish lives in the shell)
  statusFa: string;
  statusEn: string;
  isPro: boolean;
  accessLevel: "public" | "club" | "pro";
  isSample: boolean;
  authorId: string | null;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  // T1 — rich content (takeawaysJson arrives as a raw string or null)
  takeawaysJson: string | null;
  seriesName: string | null;
  seriesPosition: number | null;
};

/* T1 — takeaway repeater row (mirrors the API Zod schema) */
export type TakeawayRow = { text_fa: string; text_en: string };

/** T1 — defensive parse for the takeaways JSON string (null/empty/garbage → []). */
function parseTakeaways(raw: string | null): TakeawayRow[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? (v as TakeawayRow[]) : [];
  } catch {
    return [];
  }
}

function authorLabel(a: AuthorOption): string {
  return `${a.name || a.email.split("@")[0]}${a.title ? ` · ${a.title}` : ""} (@${a.slug})`;
}

type TagOption = { id: string; slug: string; nameFa: string; nameEn: string };
type VerticalOption = { id: string; nameFa: string; nameEn: string };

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

export function ArticleEditClient({
  article,
  authors,
  verticals,
  tags,
  activeSection,
  onDirtyChange,
}: {
  article: ArticleEditData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
  activeSection?: "BASE" | "CONTENT" | "SEO";
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [authorId, setAuthorId] = useState(article.authorId ?? "");
  const [titleFa, setTitleFa] = useState(article.titleFa);
  const [titleEn, setTitleEn] = useState(article.titleEn);
  const [excerptFa, setExcerptFa] = useState(article.excerptFa);
  const [excerptEn, setExcerptEn] = useState(article.excerptEn);
  const [bodyFa, setBodyFa] = useState(article.bodyFaText);
  const [bodyEn, setBodyEn] = useState(article.bodyEnText);
  const [cover, setCover] = useState(article.cover);
  const [publishDate, setPublishDate] = useState(article.publishDate);
  const [accessLevel, setAccessLevel] = useState(article.accessLevel ?? (article.isPro ? "club" : "public"));
  const [isSample, setIsSample] = useState(article.isSample ?? false);
  const [verticalId, setVerticalId] = useState(article.verticalId);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(
    new Set(article.tagSlugs),
  );
  const [metaTitleFa, setMetaTitleFa] = useState(article.metaTitleFa ?? "");
  const [metaTitleEn, setMetaTitleEn] = useState(article.metaTitleEn ?? "");
  const [metaDescriptionFa, setMetaDescriptionFa] = useState(
    article.metaDescriptionFa ?? "",
  );
  const [metaDescriptionEn, setMetaDescriptionEn] = useState(
    article.metaDescriptionEn ?? "",
  );

  /* T1 — takeaways repeater + series fields */
  const [takeaways, setTakeaways] = useState<TakeawayRow[]>(
    parseTakeaways(article.takeawaysJson),
  );
  const [seriesName, setSeriesName] = useState(article.seriesName ?? "");
  const [seriesPosition, setSeriesPosition] = useState(
    article.seriesPosition == null ? "" : String(article.seriesPosition),
  );

  function updateTakeaway(i: number, patch: Partial<TakeawayRow>) {
    setTakeaways((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTakeawayRow() {
    setTakeaways((rows) => [...rows, { text_fa: "", text_en: "" }]);
  }
  function removeTakeawayRow(i: number) {
    setTakeaways((rows) => rows.filter((_, idx) => idx !== i));
  }

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ titleFa?: string; titleEn?: string }>({});

  /* dirty reporting — snapshot baseline for the outer tab shell's save badge */
  const dirtyCbRef = useRef(onDirtyChange);
  const snapshot = JSON.stringify({
    authorId,
    titleFa,
    titleEn,
    excerptFa,
    excerptEn,
    bodyFa,
    bodyEn,
    cover,
    publishDate,
    accessLevel,
    isSample,
    verticalId,
    tags: [...selectedTags],
    metaTitleFa,
    metaTitleEn,
    metaDescriptionFa,
    metaDescriptionEn,
    takeaways,
    seriesName,
    seriesPosition,
  });
  const snapshotRef = useRef(snapshot);
  const cleanRef = useRef(snapshot);
  useEffect(() => {
    dirtyCbRef.current = onDirtyChange;
    snapshotRef.current = snapshot;
  }, [onDirtyChange, snapshot]);
  useEffect(() => {
    dirtyCbRef.current?.(snapshot !== cleanRef.current);
  }, [snapshot]);

  /* section grouping — undefined activeSection renders every section */
  const show = (s: "BASE" | "CONTENT" | "SEO") => activeSection === undefined || activeSection === s;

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

  /* D2 — courtesy char-limit block (server zod stays THE boundary). */
  const anyOverCap = () =>
    overCap([
      { value: titleFa, max: CAPS.title },
      { value: titleEn, max: CAPS.title },
      { value: excerptFa, max: CAPS.excerpt },
      { value: excerptEn, max: CAPS.excerpt },
      { value: metaTitleFa, max: CAPS.metaTitle },
      { value: metaTitleEn, max: CAPS.metaTitle },
      { value: metaDescriptionFa, max: CAPS.metaDescription },
      { value: metaDescriptionEn, max: CAPS.metaDescription },
    ]);

  async function onSave() {
    if (saving) return;
    if (anyOverCap()) {
      toast({ title: "Too long", description: CHAR_OVERFLOW_HINT, variant: "destructive" });
      return;
    }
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
      const res = await fetch(`/api/admin/articles/${encodeURIComponent(article.slug)}/edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titleFa: titleFa.trim(),
          titleEn: titleEn.trim(),
          excerptFa,
          excerptEn,
          bodyFa,
          bodyEn,
          cover,
          publishDate,
          isPro: accessLevel !== "public",
          accessLevel,
          isSample,
          authorId: authorId || null,
          verticalId,
          tagSlugs: [...selectedTags],
          metaTitleFa: metaTitleFa.trim() || null,
          metaTitleEn: metaTitleEn.trim() || null,
          metaDescriptionFa: metaDescriptionFa.trim() || null,
          metaDescriptionEn: metaDescriptionEn.trim() || null,
          // T1 — rich content (empty repeater → null clears; empty optionals → null)
          takeawaysJson: takeaways.map((r) => ({
            text_fa: r.text_fa.trim(),
            text_en: r.text_en.trim(),
          })),
          seriesName: seriesName.trim() || null,
          seriesPosition:
            seriesPosition.trim() === ""
              ? null
              : Math.max(1, Math.round(Number(seriesPosition) || 1)),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({
        title: "Saved",
        description: `${article.slug} updated — public pages revalidated.`,
      });
      router.refresh();
      cleanRef.current = snapshotRef.current;
      dirtyCbRef.current?.(false);
    } catch (err) {
      toast({
        title: "Save failed",
        description:
          err instanceof Error && err.message === "forbidden"
            ? "Your role cannot edit articles."
            : "The article was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* ---- basics ---- */}
      {show("BASE") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BASICS.SYS
        </p>
        <BilingualGroup
          fa="Title"
          en="Title"
          required
          faNode={
            <>
              <Input
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                dir="rtl"
                required
                aria-invalid={Boolean(errors.titleFa)}
              />
              <CharMeter value={titleFa} max={CAPS.title} />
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
              <CharMeter value={titleEn} max={CAPS.title} />
              {errors.titleEn && (
                <span className="font-mono text-[9px] font-bold text-brand">{errors.titleEn}</span>
              )}
            </>
          }
        />
        <BilingualGroup
          fa="Excerpt"
          en="Excerpt"
          faNode={
            <>
              <Textarea value={excerptFa} onChange={(e) => setExcerptFa(e.target.value)} dir="rtl" rows={3} />
              <CharMeter value={excerptFa} max={CAPS.excerpt} />
            </>
          }
          enNode={
            <>
              <Textarea value={excerptEn} onChange={(e) => setExcerptEn(e.target.value)} dir="ltr" rows={3} />
              <CharMeter value={excerptEn} max={CAPS.excerpt} />
            </>
          }
        />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Cover image">
            <ImageUpload value={cover} onChange={setCover} label="Cover image" />
          </Field>
          <Field label="Publish date">
            <Input
              type="date"
              value={publishDate}
              onChange={(e) => setPublishDate(e.target.value)}
              dir="ltr"
            />
          </Field>
          <Field label="Vertical" required>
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
        </div>
      </section>
      )}

      {/* ---- content (body group moved from BASICS) ---- */}
      {show("CONTENT") && (
      <section className="space-y-4 surface-raised p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          CONTENT.SYS
        </p>
        <BilingualGroup
          fa="Body"
          en="Body"
          faNode={
            <Textarea
              value={bodyFa}
              onChange={(e) => setBodyFa(e.target.value)}
              dir="rtl"
              rows={12}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new paragraph · ![alt](url) = image"
            />
          }
          enNode={
            <Textarea
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              dir="ltr"
              rows={12}
              className="font-mono text-xs"
              placeholder="plain text · blank line = new paragraph · ![alt](url) = image"
            />
          }
        />
      </section>
      )}

      {/* ---- state ---- */}
      {show("BASE") && (
      <section className="surface-raised p-4">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          STATE.SYS
        </p>
        <div className="flex flex-wrap items-center gap-5">
          <label className="w-56 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
            content access
            <Select value={accessLevel} onValueChange={(value: "public" | "club" | "pro") => setAccessLevel(value)}>
              <SelectTrigger className="mt-1 rounded-none border-2 border-ink bg-cream font-mono text-xs text-ink shadow-hard-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="public">Public · free</SelectItem>
                <SelectItem value="club">BYTE Club</SelectItem>
                <SelectItem value="pro">BYTE Pro</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="flex items-center gap-3">
            <Switch checked={isSample} onCheckedChange={setIsSample} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">free preview sample</span>
          </label>
          <span className="font-mono text-[10px] text-ink-soft">
            slug (fixed): <span dir="ltr">{article.slug}</span>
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

      {/* ---- author ---- */}
      {show("BASE") && (
      <section className="surface-raised p-4">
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
      )}

      {/* ---- takeaways + series (T1) ---- */}
      {show("CONTENT") && (
      <section className="surface-raised p-4">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          TAKEAWAYS.SYS ({takeaways.length})
        </p>
        {takeaways.length === 0 ? (
          <p className="mb-4 font-mono text-xs text-ink-soft">
            no rows yet — key takeaways render in a boxed list near the top
          </p>
        ) : (
          <div className="mb-4 space-y-3">
            {takeaways.map((row, i) => (
              <div key={i} className="border-2 border-line p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                    TAKEAWAY {String(i + 1).padStart(2, "0")}
                  </span>
                  {takeaways.length > 1 && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => removeTakeawayRow(i)}
                      aria-label={`Remove takeaway ${i + 1}`}
                      className="min-h-[24px] border-2 border-brand bg-brand-deep px-2 font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-brand-deep"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden /> X
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Text (FA)">
                    <Textarea
                      value={row.text_fa}
                      onChange={(e) => updateTakeaway(i, { text_fa: e.target.value })}
                      dir="rtl"
                      rows={2}
                    />
                  </Field>
                  <Field label="Text (EN)">
                    <Textarea
                      value={row.text_en}
                      onChange={(e) => updateTakeaway(i, { text_en: e.target.value })}
                      dir="ltr"
                      rows={2}
                    />
                  </Field>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="border-t-2 border-dashed border-line pt-3">
          <Button
            type="button"
            onClick={addTakeawayRow}
            className="min-h-[32px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
            Add Row
          </Button>
        </div>
      </section>
      )}

      {show("CONTENT") && (
      <section className="surface-raised p-4">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SERIES.SYS
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="نام مجموعه / Series name" hint="articles sharing a name link to each other">
            <Input
              value={seriesName}
              onChange={(e) => setSeriesName(e.target.value)}
              placeholder="e.g. Sourdough School"
              dir="ltr"
            />
          </Field>
          <Field label="Part (position)" hint="1-based ordering within the series">
            <Input
              type="number"
              min={1}
              max={999}
              value={seriesPosition}
              onChange={(e) => setSeriesPosition(e.target.value)}
              dir="ltr"
            />
          </Field>
        </div>
      </section>
      )}

      {/* ---- SEO ---- */}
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
          PUT /api/admin/articles/{article.slug}/edit
        </span>
      </div>
    </div>
  );
}
