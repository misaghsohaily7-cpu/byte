"use client";

/**
 * CLUB.GATING — the owner's runtime switch (R5b Phase 3).
 * PATCH /api/admin/settings/gating → Setting row flips + full revalidate
 * sweep server-side. Optimistic UI with honest busy/error states; the
 * switch reflects the SERVER value (initialEnabled), not local guessing.
 */
import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Surface } from "@/components/ui/surface";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export function GatingToggleCard({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  async function flip(next: boolean) {
    setBusy(true);
    const previous = enabled;
    setEnabled(next); // optimistic
    try {
      const res = await fetch("/api/admin/settings/gating", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { enabled: boolean };
      setEnabled(data.enabled); // settle on the server truth
      toast({
        description: `GATING ${data.enabled ? "ON" : "OFF"} — revalidate sweep fired`,
      });
    } catch {
      setEnabled(previous); // roll back on any failure
      toast({ description: "GATING FLIP FAILED — try again", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface variant="raised" className="p-4" data-number-locale="latin">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          club.gating
        </h2>
        <Switch
          checked={enabled}
          onCheckedChange={flip}
          disabled={busy}
          aria-label="Toggle BYTE CLUB gating"
        />
      </div>
      <dl className="mt-3 space-y-1.5 font-mono text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="uppercase tracking-wider text-ink-soft">state</dt>
          <dd>
            <Badge variant={enabled ? "success" : "muted"} size="xs" className="font-mono uppercase">
              {enabled ? "ON — members only" : "OFF — everything free"}
            </Badge>
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="uppercase tracking-wider text-ink-soft">storage</dt>
          <dd>Setting[&quot;gating_enabled&quot;]</dd>
        </div>
      </dl>
      <p className="mt-3 flex items-start gap-2 border-t-2 border-line pt-2 font-mono text-[10px] leading-relaxed text-ink-soft">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
        ON = pro step bodies + pro notes are stripped server-side for
        non-members (anonymous, plain users). Admins + active members see
        everything. OFF = pre-Club pages, byte for byte.
      </p>
    </Surface>
  );
}
