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
import { Loader2, Save } from "lucide-react";
import type { UserProfileRow } from "@/lib/repositories/users";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { normalizeHandleInput } from "@/lib/schemas/influencer";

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
    <label className="block space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        {label}
      </span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </label>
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
                  ? "Check the fields (handle format / specialty)."
                  : "The profile was NOT saved — try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* ---- identity (read-only) ---- */}
      <section className="border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          IDENTITY.SYS (read-only)
        </p>
        <p className="mt-2 font-mono text-xs">
          <span dir="ltr">{profile.email}</span>
          <span className="ms-3 border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
            {profile.role}
          </span>
        </p>
      </section>

      {/* ---- public profile ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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

      {/* ---- influencer profile (I1) ---- */}
      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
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
            <select
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="h-10 w-full border-2 border-ink bg-cream px-2 font-mono text-xs"
            >
              <option value="">— none —</option>
              {verticals.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {v.nameEn}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
              <Switch checked={isVerified} onCheckedChange={setIsVerified} /> verified creator
            </label>
          </div>
        </div>
        {handle && (
          <p className="font-mono text-[10px] text-ink-soft">
            public page: <span dir="ltr">/creators/{handle}</span>
          </p>
        )}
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
          onClick={() => router.push("/admin/users")}
          className="min-h-[40px] border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm"
        >
          Back to users
        </Button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          PUT /api/admin/users/{profile.id}/profile
        </span>
      </div>
    </div>
  );
}
