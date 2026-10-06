"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Loader2, Save } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { PickMediaButton } from "@/components/admin/media-picker";
import { normalizeHandleInput } from "@/lib/schemas/influencer";

export type CreatorProfileValues = {
  name: string | null;
  instagramHandle: string | null;
  instagramFollowers: number | null;
  bioFa: string | null;
  bioEn: string | null;
  avatar: string | null;
  specialty: string | null;
  isVerified: boolean;
};

export type CreatorVerticalOption = { id: string; nameFa: string; nameEn: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      {children}
      {hint && <span className="block font-mono text-[9px] text-ink-soft">{hint}</span>}
    </label>
  );
}

export function CreatorProfileClient({
  profile,
  verticals,
}: {
  profile: CreatorProfileValues;
  verticals: CreatorVerticalOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [handle, setHandle] = useState(profile.instagramHandle ?? "");
  const [bioFa, setBioFa] = useState(profile.bioFa ?? "");
  const [bioEn, setBioEn] = useState(profile.bioEn ?? "");
  const [avatar, setAvatar] = useState(profile.avatar ?? "");
  const [specialty, setSpecialty] = useState(profile.specialty ?? "");
  const [saving, setSaving] = useState(false);

  async function onSave() {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/creator/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramHandle: handle.trim().toLowerCase(),
          bioFa: bioFa.trim() || null,
          bioEn: bioEn.trim() || null,
          avatar: avatar.trim() || null,
          specialty: specialty || null,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || payload.error) {
        const messages: Record<string, string> = {
          handle_conflict: "That handle is already taken — try another.",
          invalid_input: "Check the handle format and specialty.",
          forbidden: "Your account cannot edit this profile.",
        };
        throw new Error(messages[payload.error ?? ""] ?? "The profile was NOT saved — try again.");
      }
      toast({ title: "Saved", description: "Your public profile is up to date." });
      router.refresh();
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "unknown",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">My profile</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          This is what visitors see on your public creator page.
        </p>
      </div>

      <section className="space-y-4 border-2 border-ink bg-surface p-4 shadow-hard">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Instagram handle" hint="no @ · letters, numbers, dot, underscore · lowercase, unique">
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
          <Field label="Followers" hint="read-only — BYTE refreshes this for you">
            <Input value={profile.instagramFollowers ?? "—"} readOnly disabled dir="ltr" className="font-mono" />
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Bio (FA)" hint="max 500 characters">
            <Textarea value={bioFa} onChange={(e) => setBioFa(e.target.value)} dir="rtl" rows={4} maxLength={500} />
          </Field>
          <Field label="Bio (EN)" hint="max 500 characters">
            <Textarea value={bioEn} onChange={(e) => setBioEn(e.target.value)} dir="ltr" rows={4} maxLength={500} />
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Profile image" hint="upload or pick from the media library">
            <div className="flex items-center gap-3">
              {avatar ? (
                <img src={avatar} alt="" width={48} height={48} className="h-12 w-12 rounded-full border-2 border-ink object-cover" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-line bg-surface-dim font-mono text-[9px] text-ink-soft">
                  none
                </span>
              )}
              <div className="flex flex-col items-start gap-1">
                <PickMediaButton label={avatar ? "replace image" : "choose image"} onPick={(url) => setAvatar(url)} />
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar("")}
                    className="font-mono text-[9px] uppercase tracking-widest text-brand-deep hover:underline"
                  >
                    remove image
                  </button>
                )}
              </div>
            </div>
          </Field>
          <Field label="Specialty" hint="your main world">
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
        </div>

        <p className="flex items-center gap-2 border-2 border-line bg-surface-dim px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          <BadgeCheck className={profile.isVerified ? "h-4 w-4 text-brand" : "h-4 w-4 text-ink-soft"} aria-hidden />
          {profile.isVerified ? "Verified creator" : "Not verified"} — verification is set by the BYTE team.
        </p>
      </section>

      <div className="flex items-center gap-3">
        <Button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="min-h-[44px] border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Save className="mr-2 h-4 w-4" aria-hidden />}
          {saving ? "Saving…" : "Save profile"}
        </Button>
        {handle && (
          <a
            href={`/creators/${handle}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[10px] uppercase tracking-widest text-ink-soft hover:text-ink"
          >
            view public page ↗
          </a>
        )}
      </div>
    </div>
  );
}
