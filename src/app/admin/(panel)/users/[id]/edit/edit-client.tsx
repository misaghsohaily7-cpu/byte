"use client";

/**
 * /admin/users/[id]/edit client (C1) — public profile fields only:
 * name, bioFa/bioEn, avatar URL, title, slug. Email/role shown read-only
 * (role changes live in /admin/users; passwords in their own flows).
 * Save → PUT /api/admin/users/[id]/profile (requireAdmin server-side).
 * Empty slug = "not an author" — no badge, no /writers page.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { UserProfileRow } from "@/lib/repositories/users";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { normalizeHandleInput } from "@/lib/schemas/influencer";
import { parseEditorialProfile, type EditorialProfile } from "@/lib/schemas/editorial-profile";

export type VerticalOption = { id: string; nameFa: string; nameEn: string };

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
    <div className="space-y-1.5">
      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        {label}
      </span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </div>
  );
}

export function UserProfileEditClient({
  profile,
  verticals = [],
}: {
  profile: UserProfileRow;
  verticals?: VerticalOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState(profile.name ?? "");
  const [bioFa, setBioFa] = useState(profile.bioFa ?? "");
  const [bioEn, setBioEn] = useState(profile.bioEn ?? "");
  const [avatar, setAvatar] = useState(profile.avatar ?? "");
  const [title, setTitle] = useState(profile.title ?? "");
  const [slug, setSlug] = useState(profile.slug ?? "");
  /* I1 — influencer profile */
  const [handle, setHandle] = useState(profile.instagramHandle ?? "");
  const [specialty, setSpecialty] = useState(profile.specialty ?? "");
  const [isVerified, setIsVerified] = useState(profile.isVerified);
  const [resume, setResume] = useState<EditorialProfile>(() => parseEditorialProfile(profile.editorProfile));

  const [saving, setSaving] = useState(false);

  function slugifyInput(v: string): string {
    return v
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64);
  }

  async function onSave() {
    if (saving) return;
    if (name.trim().length < 2) {
      toast({
        title: "Validation failed",
        description: "Name is required (min 2 chars).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(profile.id)}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          bioFa: bioFa.trim() || null,
          bioEn: bioEn.trim() || null,
          avatar: avatar.trim() || null,
          title: title.trim() || null,
          slug: slugifyInput(slug) || null,
          /* I1 — influencer fields ("" handle collapses to null server-side) */
          instagramHandle: handle.trim().toLowerCase(),
          specialty: specialty || null,
          isVerified,
          editorProfile: resume,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        profile?: { slug: string | null };
      };
      if (!res.ok || payload.error) {
        throw new Error(payload.error ?? String(res.status));
      }
      toast({
        title: "Saved",
        description: payload.profile?.slug
          ? `Profile live at /writers/${payload.profile.slug}`
          : "Profile saved — user is not publicly attributed (no slug).",
      });
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "unknown";
      toast({
        title: "Save failed",
        description:
          msg === "forbidden"
            ? "Admin role required."
            : msg === "slug_conflict"
              ? "That slug is already taken by another user."
              : msg === "handle_conflict"
                ? "That Instagram handle is already used by another account."
                : msg === "invalid_input"
                  ? "Check the profile fields, HTTPS links, handle format and specialty."
                  : "The profile was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6" data-number-locale="latin">
      {/* ---- identity (read-only) ---- */}
      <Surface variant="raised" asChild className="p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            IDENTITY.SYS (read-only)
          </p>
          <p className="mt-2 flex items-center gap-2 font-mono text-xs">
            <span dir="ltr">{profile.email}</span>
            <Badge variant="muted" size="xs" className="font-mono uppercase">
              {profile.role}
            </Badge>
          </p>
        </section>
      </Surface>

      {/* ---- public profile ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            AUTHOR.SYS
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Display name">
              <Input value={name} onChange={(e) => setName(e.target.value)} dir="rtl" required />
            </Field>
            <Field label="Title" hint="e.g. نویسنده ارشد / Senior Writer">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Bio (FA)" hint="max 500 chars">
              <Textarea value={bioFa} onChange={(e) => setBioFa(e.target.value)} dir="rtl" rows={4} />
            </Field>
            <Field label="Bio (EN)" hint="max 500 chars">
              <Textarea value={bioEn} onChange={(e) => setBioEn(e.target.value)} dir="ltr" rows={4} />
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Avatar URL">
              <Input value={avatar} onChange={(e) => setAvatar(e.target.value)} dir="ltr" placeholder="/uploads/…" className="font-mono" />
            </Field>
            <Field
              label="Profile slug"
              hint="public URL key → /writers/[slug] · empty = not an author"
            >
              <Input
                value={slug}
                onChange={(e) => setSlug(slugifyInput(e.target.value))}
                dir="ltr"
                placeholder="senior-writer"
                className="font-mono"
              />
            </Field>
          </div>
          {slug && (
            <p className="font-mono text-[10px] text-ink-soft">
              public page: <span dir="ltr">/writers/{slug}</span>
            </p>
          )}
        </section>
      </Surface>

      {/* ---- editorial resume ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <div>
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">EDITORIAL RESUME · PUBLIC</h2>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-ink-soft">این اطلاعات در صفحهٔ عمومی نویسنده نمایش داده می‌شود. ایمیل، شماره تماس و اطلاعات خصوصی را اینجا وارد نکنید. رزومه فقط با داشتن نشانی عمومی نویسنده (slug) قابل مشاهده است.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Professional headline (FA)"><Input value={resume.headlineFa} onChange={(e) => setResume((v) => ({ ...v, headlineFa: e.target.value }))} dir="rtl" maxLength={140} /></Field>
            <Field label="Professional headline (EN)"><Input value={resume.headlineEn} onChange={(e) => setResume((v) => ({ ...v, headlineEn: e.target.value }))} dir="ltr" maxLength={140} /></Field>
            <Field label="Location (FA) · optional"><Input value={resume.locationFa} onChange={(e) => setResume((v) => ({ ...v, locationFa: e.target.value }))} dir="rtl" maxLength={80} /></Field>
            <Field label="Location (EN) · optional"><Input value={resume.locationEn} onChange={(e) => setResume((v) => ({ ...v, locationEn: e.target.value }))} dir="ltr" maxLength={80} /></Field>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Field label="Expertise (FA)" hint="یک تخصص در هر خط · حداکثر ۱۲ مورد"><Textarea value={resume.expertiseFa.join("\n")} onChange={(e) => setResume((v) => ({ ...v, expertiseFa: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 12) }))} dir="rtl" rows={4} /></Field>
            <Field label="Expertise (EN)" hint="One item per line · max 12"><Textarea value={resume.expertiseEn.join("\n")} onChange={(e) => setResume((v) => ({ ...v, expertiseEn: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 12) }))} dir="ltr" rows={4} /></Field>
            <Field label="Experience / career highlights (FA)" hint="یک مورد در هر خط · حداکثر ۱۲ مورد"><Textarea value={resume.experienceFa.join("\n")} onChange={(e) => setResume((v) => ({ ...v, experienceFa: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 12) }))} dir="rtl" rows={5} /></Field>
            <Field label="Experience / career highlights (EN)" hint="One item per line · max 12"><Textarea value={resume.experienceEn.join("\n")} onChange={(e) => setResume((v) => ({ ...v, experienceEn: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 12) }))} dir="ltr" rows={5} /></Field>
            <Field label="Education & certifications (FA)" hint="یک مدرک یا گواهی در هر خط · حداکثر ۱۰ مورد"><Textarea value={resume.educationFa.join("\n")} onChange={(e) => setResume((v) => ({ ...v, educationFa: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10) }))} dir="rtl" rows={4} /></Field>
            <Field label="Education & certifications (EN)" hint="One degree or certification per line · max 10"><Textarea value={resume.educationEn.join("\n")} onChange={(e) => setResume((v) => ({ ...v, educationEn: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10) }))} dir="ltr" rows={4} /></Field>
            <Field label="Languages (FA)" hint="یک زبان در هر خط · حداکثر ۱۰ مورد"><Textarea value={resume.languagesFa.join("\n")} onChange={(e) => setResume((v) => ({ ...v, languagesFa: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10) }))} dir="rtl" rows={3} /></Field>
            <Field label="Languages (EN)" hint="One language per line · max 10"><Textarea value={resume.languagesEn.join("\n")} onChange={(e) => setResume((v) => ({ ...v, languagesEn: e.target.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10) }))} dir="ltr" rows={3} /></Field>
          </div>
          <div className="space-y-3 border-t-2 border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-mono text-xs font-bold uppercase tracking-wider">Public links</h3><p className="mt-1 text-xs text-ink-soft">فقط نشانی امن HTTPS نمایش داده می‌شود؛ اطلاعات تماس خصوصی وارد نکنید.</p></div>
              <Button type="button" variant="outline" size="sm" onClick={() => setResume((v) => ({ ...v, socialLinks: [...v.socialLinks, { labelFa: "", labelEn: "", url: "" }].slice(0, 8) }))} disabled={resume.socialLinks.length >= 8} className="font-mono text-[10px] uppercase tracking-wider"><Plus className="me-1.5 h-4 w-4" aria-hidden /> Add link</Button>
            </div>
            <div className="space-y-2">
              {resume.socialLinks.map((link, index) => (
                <Surface key={index} variant="flat" className="grid gap-2 p-3 sm:grid-cols-[1fr_1fr_minmax(180px,2fr)_auto] sm:items-end">
                  <Field label="Label (FA)"><Input value={link.labelFa} onChange={(e) => setResume((v) => ({ ...v, socialLinks: v.socialLinks.map((row, i) => i === index ? { ...row, labelFa: e.target.value } : row) }))} dir="rtl" maxLength={40} /></Field>
                  <Field label="Label (EN)"><Input value={link.labelEn} onChange={(e) => setResume((v) => ({ ...v, socialLinks: v.socialLinks.map((row, i) => i === index ? { ...row, labelEn: e.target.value } : row) }))} dir="ltr" maxLength={40} /></Field>
                  <Field label="HTTPS URL"><Input value={link.url} onChange={(e) => setResume((v) => ({ ...v, socialLinks: v.socialLinks.map((row, i) => i === index ? { ...row, url: e.target.value } : row) }))} dir="ltr" placeholder="https://…" className="font-mono text-xs" /></Field>
                  <Button type="button" variant="outline" size="icon-sm" aria-label={"Remove link " + (index + 1)} onClick={() => setResume((v) => ({ ...v, socialLinks: v.socialLinks.filter((_, i) => i !== index) }))} className="border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"><Trash2 className="h-4 w-4" aria-hidden /></Button>
                </Surface>
              ))}
              {resume.socialLinks.length === 0 && <p className="rounded-base border-2 border-dashed border-line px-3 py-4 text-xs text-ink-soft">No public links added.</p>}
            </div>
          </div>
        </section>
      </Surface>

      {/* ---- influencer profile (I1) ---- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            CREATOR.SYS (influencer)
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Instagram handle" hint="no @ · 1–30 of a–z 0–9 . _ · lowercase, unique">
              <div className="flex items-center gap-1">
                <span className="font-mono text-sm text-ink-soft">@</span>
                <Input
                  value={handle}
                  onChange={(e) => setHandle(normalizeHandleInput(e.target.value))}
                  dir="ltr"
                  placeholder="chef_ali"
                  className="font-mono"
                />
              </div>
            </Field>
            <Field label="Followers" hint="read-only — refreshed server-side only">
              <Input
                value={profile.instagramFollowers ?? "—"}
                readOnly
                disabled
                dir="ltr"
                className="font-mono"
              />
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Specialty" hint="the creator's main vertical">
              <Select value={specialty || "__none__"} onValueChange={(value) => setSpecialty(value === "__none__" ? "" : value)}>
                <SelectTrigger className="bg-cream font-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— none —</SelectItem>
                  {verticals.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.id} · {v.nameEn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                <Switch checked={isVerified} onCheckedChange={setIsVerified} />
                <span>verified creator</span>
              </label>
            </div>
          </div>
          {handle && (
            <p className="font-mono text-[10px] text-ink-soft">
              public page: <span dir="ltr">/creators/{handle}</span>
            </p>
          )}
        </section>
      </Surface>

      {/* ---- actions ---- */}
      <Surface variant="raised" className="flex flex-wrap items-center gap-3 p-4">
        <Button
          type="button"
          variant="ink"
          size="sm"
          onClick={onSave}
          disabled={saving}
          className="gap-2 font-mono text-xs uppercase tracking-widest"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/admin/users")}
          className="font-mono text-xs uppercase tracking-widest"
        >
          Back to users
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/users/{profile.id}/profile
        </span>
      </Surface>
    </div>
  );
}
