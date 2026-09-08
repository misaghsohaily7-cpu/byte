"use client";

/**
 * /admin/articles/[id]/edit client (B2) — simple, utilitarian form.
 * Two-column bilingual field groups (FA | EN), SEO group, tag chips,
 * published/isPro switches. Plain-text body (round-trips to the stored
 * block model server-side). Save → PUT /api/admin/articles/<slug>/edit
 * (requirePanel + zod server-side); Cancel → /admin/content.
 * The slug is displayed but never editable.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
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
  isPro: boolean;
  authorId: string | null;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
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

export function ArticleEditClient({
  article,
  authors,
  verticals,
  tags,
}: {
  article: ArticleEditData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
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
  const [published, setPublished] = useState(article.published);
  const [isPro, setIsPro] = useState(article.isPro);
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

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ titleFa?: string; titleEn?: string }>({});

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
          published,
          isPro,
          authorId: authorId || null,
          verticalId,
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
        description: `${article.slug} updated — public pages revalidated.`,
      });
      router.refresh();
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
          fa="Excerpt"
          en="Excerpt"
          faNode={
            <Textarea value={excerptFa} onChange={(e) => setExcerptFa(e.target.value)} dir="rtl" rows={3} />
          }
          enNode={
            <Textarea value={excerptEn} onChange={(e) => setExcerptEn(e.target.value)} dir="ltr" rows={3} />
          }
        />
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
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Cover image URL" hint="URL input — upload lands later">
            <Input value={cover} onChange={(e) => setCover(e.target.value)} dir="ltr" placeholder="/img/…" />
          </Field>
          <Field label="Publish date">
            <Input
              type="date"
              value={publishDate}
              onChange={(e) => setPublishDate(e.target.value)}
              dir="ltr"
            />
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
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">
              Published
            </span>
          </label>
          <label className="flex items-center gap-3">
            <Switch checked={isPro} onCheckedChange={setIsPro} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">
              BYTE CLUB (pro)
            </span>
          </label>
          <span className="font-mono text-[10px] text-ink-soft">
            slug (fixed): <span dir="ltr">{article.slug}</span>
          </span>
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

      {/* ---- SEO ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SEO.DAT
        </p>
        <BilingualGroup
          fa="Meta title"
          en="Meta title"
          faNode={
            <Input value={metaTitleFa} onChange={(e) => setMetaTitleFa(e.target.value)} dir="rtl" />
          }
          enNode={
            <Input value={metaTitleEn} onChange={(e) => setMetaTitleEn(e.target.value)} dir="ltr" />
          }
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
          PUT /api/admin/articles/{article.slug}/edit
        </span>
      </div>
    </div>
  );
}
