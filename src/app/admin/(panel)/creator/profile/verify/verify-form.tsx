"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, ImagePlus, LoaderCircle } from "lucide-react";

import { PickMediaButton } from "@/components/admin/media-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

/**
 * VerifyForm (I6) — the influencer uploads a screenshot of their Instagram
 * profile (+ an optional note) for admin review.
 */
export function VerifyForm({ currentProof }: { currentProof: string | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const [proof, setProof] = useState(currentProof ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy || !proof) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/creator/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proof, note: note.trim() || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok || data.error) {
        throw new Error(
          data.error === "no_handle"
            ? "Add your Instagram handle to your profile first."
            : "Could not submit — try again.",
        );
      }
      toast({ title: "Submitted for verification", description: "Our team will review your proof." });
      router.refresh();
    } catch (e) {
      toast({ title: "Failed", description: e instanceof Error ? e.message : "unknown", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Screenshot of your Instagram profile *
        </p>
        {proof ? (
          <div className="relative">
            <img src={proof} alt="" className="max-h-72 w-full rounded-base border-2 border-border object-contain shadow-shadow" />
            <Button
              type="button"
              variant="neutral"
              size="xs"
              onClick={() => setProof("")}
              className="absolute end-2 top-2"
            >
              remove
            </Button>
          </div>
        ) : (
          <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-base border-2 border-dashed border-border bg-surface-dim text-center">
            <ImagePlus className="size-7 text-ink-soft" aria-hidden />
            <span className="font-mono text-xs text-ink-soft">
              Show your handle + follower count
            </span>
            <PickMediaButton label="upload screenshot" onPick={(url) => setProof(url)} />
          </div>
        )}
      </div>

      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Note for the team (optional)
        </span>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Anything that helps us confirm it's you…"
          className="border-2 border-border bg-cream text-sm"
        />
      </label>

      <Button
        type="button"
        variant="default"
        onClick={() => void submit()}
        disabled={busy || !proof}
        className="w-full"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <BadgeCheck aria-hidden />} Submit for verification
      </Button>
    </div>
  );
}
