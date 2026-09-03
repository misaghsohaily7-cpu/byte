"use client";

/**
 * /admin/members client (R5b Phase 4) — utilitarian, dir=ltr, English.
 * Stats cards · expiring-soon band (≤7d) · GRANT form (searchable user
 * picker + plan + duration) · membership table with EXTEND (+30d/+1y)
 * and REVOKE (confirm modal). All writes go through
 * /api/admin/members* (requireAdmin — real 403 for editors); every
 * action re-fetches the list so the table always shows server truth.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Crown, Search, ShieldAlert } from "lucide-react";
import type { AdminMemberRow, MembershipStats, PlanView } from "@/lib/repositories/members";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type PickerUser = { id: string; email: string; name: string | null; role: string };

type MembersPayload = {
  rows: AdminMemberRow[];
  stats: MembershipStats;
  plans: PlanView[];
};

const DURATIONS = [
  { value: "30", label: "30 days" },
  { value: "365", label: "1 year" },
  { value: "lifetime", label: "lifetime" },
] as const;

function statusChipClass(status: AdminMemberRow["status"]): string {
  if (status === "active") return "bg-leaf text-ink";
  if (status === "expired") return "bg-mustard text-ink";
  return "bg-surface-dim text-ink-soft";
}

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("en-US") : "—";
}

export function MembersClient() {
  const { toast } = useToast();
  const [data, setData] = useState<MembersPayload | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  /* ---- grant form ---- */
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickerUser[]>([]);
  const [selected, setSelected] = useState<PickerUser | null>(null);
  const [planSlug, setPlanSlug] = useState("");
  const [duration, setDuration] = useState<string>("30");
  const [granting, setGranting] = useState(false);
  const [pickerFocused, setPickerFocused] = useState(false);

  /* ---- revoke modal ---- */
  const [revokeTarget, setRevokeTarget] = useState<AdminMemberRow | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/members", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const payload = (await res.json()) as MembersPayload;
      setData(payload);
      setLoadFailed(false);
      setPlanSlug((prev) => prev || payload.plans[0]?.slug || "");
    } catch {
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /* ---- debounced user search (reuses the admin users API) ---- */
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    searchTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/admin/users?q=${encodeURIComponent(term)}`, {
            cache: "no-store",
          });
          if (!res.ok) return;
          const payload = (await res.json()) as { users: PickerUser[] };
          setResults(payload.users.slice(0, 6));
        } catch {
          /* picker is best-effort */
        }
      })();
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [q]);

  async function grant() {
    if (!selected || !planSlug) return;
    setGranting(true);
    try {
      const res = await fetch("/api/admin/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selected.id,
          planSlug,
          days: duration === "lifetime" ? null : Number(duration),
        }),
      });
      if (res.status === 201) {
        toast({ description: `Membership granted — ${selected.email}` });
        setSelected(null);
        setQ("");
        await load();
      } else if (res.status === 409) {
        toast({
          description: "User already holds an ACTIVE membership — extend or revoke instead.",
          variant: "destructive",
        });
      } else {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        toast({
          description: `Grant failed — ${payload?.error ?? res.status}`,
          variant: "destructive",
        });
      }
    } catch {
      toast({ description: "Grant failed — network error", variant: "destructive" });
    } finally {
      setGranting(false);
    }
  }

  async function patch(id: string, body: Record<string, unknown>, okMsg: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        toast({ description: okMsg });
        await load();
        return true;
      }
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      toast({
        description: `Action failed — ${payload?.error ?? res.status}`,
        variant: "destructive",
      });
      return false;
    } catch {
      toast({ description: "Action failed — network error", variant: "destructive" });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  if (loadFailed && !data) {
    return (
      <div className="flex items-center gap-2 border-2 border-ink bg-surface p-4 font-mono text-xs font-bold text-brand shadow-hard">
        <ShieldAlert className="h-4 w-4" aria-hidden /> Members API unreachable — refresh.
      </div>
    );
  }
  if (!data) {
    return (
      <div aria-busy="true" className="border-2 border-ink bg-surface p-4 font-mono text-xs text-ink-soft shadow-hard">
        <span className="inline-block h-2 w-2 animate-blink bg-brand" aria-hidden /> LOADING…
      </div>
    );
  }

  const expiringSoon = data.rows.filter(
    (r) => r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7,
  );

  return (
    <div className="space-y-4">
      {/* ---------- stat cards ---------- */}
      <div className="grid gap-3 sm:grid-cols-4">
        {(
          [
            { label: "ACTIVE", value: data.stats.active, cls: "bg-leaf" },
            { label: "EXPIRED", value: data.stats.expired, cls: "bg-mustard" },
            { label: "CANCELLED", value: data.stats.cancelled, cls: "bg-surface-dim" },
            { label: "TOTAL", value: data.stats.total, cls: "bg-cream" },
          ] as const
        ).map((s) => (
          <div key={s.label} className="border-2 border-ink bg-surface p-3 shadow-hard-sm">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
              {s.label}
            </p>
            <p className="mt-1 flex items-center gap-2 font-mono text-2xl font-bold">
              <span aria-hidden className={cn("h-3 w-3 border border-ink", s.cls)} />
              {String(s.value).padStart(2, "0")}
            </p>
          </div>
        ))}
      </div>

      {/* ---------- expiring soon ---------- */}
      {expiringSoon.length > 0 && (
        <div className="border-2 border-ink bg-mustard p-3 shadow-hard-sm">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
            EXPIRING WITHIN 7 DAYS
          </p>
          <ul className="mt-1.5 space-y-1 font-mono text-xs font-bold">
            {expiringSoon.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span>{r.userEmail}</span>
                <span className="text-ink-soft">
                  {r.planNameEn} · {r.daysLeft}d left
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---------- grant form ---------- */}
      <div className="border-2 border-ink bg-surface p-4 shadow-hard">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <Crown className="h-3.5 w-3.5" aria-hidden /> Grant membership
          <span className="ml-auto border border-ink px-1.5 py-px font-mono text-[9px] font-normal text-ink-soft">
            source: manual
          </span>
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] md:items-start">
          {/* user picker */}
          <div className="relative">
            <label htmlFor="member-user" className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              user
            </label>
            {selected ? (
              <div className="flex items-center justify-between gap-2 border-2 border-ink bg-cream px-2.5 py-2 font-mono text-xs shadow-hard-sm">
                <span className="truncate">
                  {selected.email}
                  {selected.name ? ` — ${selected.name}` : ""}
                  <span className="ml-1.5 border border-ink bg-surface-dim px-1 text-[9px] uppercase">
                    {selected.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="border border-ink bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold hover:bg-mustard"
                >
                  change
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" aria-hidden />
                  <Input
                    id="member-user"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onFocus={() => setPickerFocused(true)}
                    onBlur={() => window.setTimeout(() => setPickerFocused(false), 150)}
                    placeholder="search email or name…"
                    className="rounded-none border-2 border-ink bg-cream pl-8 font-mono text-xs shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                    autoComplete="off"
                  />
                </div>
                {pickerFocused && results.length > 0 && (
                  <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto border-2 border-ink bg-surface shadow-hard scrollbar-thin scrollbar-thumb-ink/30">
                    {results.map((u) => (
                      <li key={u.id}>
                        <button
                          type="button"
                          /* onMouseDown + preventDefault — selection fires
                             BEFORE the input's blur can unmount the list
                             (the classic dropdown race; keyboard Enter
                             still works via onClick) */
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelected(u);
                            setResults([]);
                            setQ("");
                          }}
                          onClick={() => {
                            setSelected(u);
                            setResults([]);
                            setQ("");
                          }}
                          className="flex w-full flex-col items-start gap-0.5 border-b border-line px-2.5 py-2 text-start font-mono text-xs hover:bg-mustard/40"
                        >
                          <span className="font-bold">{u.email}</span>
                          <span className="text-[10px] text-ink-soft">
                            {u.name ?? "no name"} · {u.role}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          {/* plan */}
          <div>
            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              plan
            </label>
            <Select value={planSlug} onValueChange={setPlanSlug}>
              <SelectTrigger className="rounded-none border-2 border-ink bg-cream font-mono text-xs shadow-hard-sm">
                <SelectValue placeholder="plan" />
              </SelectTrigger>
              <SelectContent>
                {data.plans.map((p) => (
                  <SelectItem key={p.id} value={p.slug}>
                    {p.nameEn} ({p.slug})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* duration */}
          <div>
            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              duration
            </label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger className="rounded-none border-2 border-ink bg-cream font-mono text-xs shadow-hard-sm">
                <SelectValue placeholder="duration" />
              </SelectTrigger>
              <SelectContent>
                {DURATIONS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end">
            <RetroButton
              tone="primary"
              disabled={!selected || !planSlug || granting}
              onClick={() => void grant()}
              className="h-9 w-full px-4 font-mono text-[11px] md:w-auto"
            >
              {granting ? "GRANTING…" : "GRANT"}
            </RetroButton>
          </div>
        </div>
      </div>

      {/* ---------- members table ---------- */}
      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="max-h-[32rem] overflow-y-auto scrollbar-thin scrollbar-thumb-ink/30">
          <table className="w-full border-collapse font-mono text-xs">
            <thead className="sticky top-0 bg-ink text-cream">
              <tr>
                {["USER", "PLAN", "STATUS", "STARTED", "EXPIRY", "SOURCE", "ACTIONS"].map((h) => (
                  <th key={h} className="border-b-2 border-ink px-3 py-2 text-left font-bold uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-ink-soft">
                    No memberships yet — grant the first one above.
                  </td>
                </tr>
              )}
              {data.rows.map((r) => {
                const extendable = r.status !== "cancelled" && r.expiresAt !== null;
                return (
                  <tr key={r.id} className="border-b border-line last:border-b-0">
                    <td className="px-3 py-2">
                      <div className="font-bold">{r.userEmail}</div>
                      <div className="text-[10px] text-ink-soft">
                        {r.userName ?? "—"} · {r.userRole}
                      </div>
                    </td>
                    <td className="px-3 py-2">{r.planNameEn}</td>
                    <td className="px-3 py-2">
                      <span className={cn("border border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase", statusChipClass(r.status))}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px]">{fmtDate(r.startedAt)}</td>
                    <td className="px-3 py-2 text-[11px]">
                      {r.expiresAt ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          {fmtDate(r.expiresAt)}
                          {r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7 && (
                            <span className="bg-mustard px-1 py-px text-[9px] font-bold">
                              {r.daysLeft}d
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="font-bold uppercase text-brand-deep">lifetime</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className="border border-ink bg-surface-dim px-1.5 py-0.5 text-[9px] font-bold uppercase">
                        {r.source}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {extendable && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void patch(r.id, { action: "extend", days: 30 }, `Extended +30d — ${r.userEmail}`)}
                              className="border border-ink bg-cream px-1.5 py-0.5 text-[10px] font-bold uppercase hover:bg-mustard disabled:opacity-40"
                            >
                              +30d
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void patch(r.id, { action: "extend", days: 365 }, `Extended +1y — ${r.userEmail}`)}
                              className="border border-ink bg-cream px-1.5 py-0.5 text-[10px] font-bold uppercase hover:bg-mustard disabled:opacity-40"
                            >
                              +1y
                            </button>
                          </>
                        )}
                        {r.status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => setRevokeTarget(r)}
                            className="border border-ink bg-surface-dim px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand hover:bg-brand hover:text-ink disabled:opacity-40"
                          >
                            revoke
                          </button>
                        )}
                        {r.status === "cancelled" && <span className="text-[10px] text-ink-soft">—</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------- revoke confirm ---------- */}
      <AlertDialog open={revokeTarget !== null} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <AlertDialogContent className="rounded-none border-2 border-ink bg-surface shadow-hard">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono uppercase tracking-widest">
              Revoke membership?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {revokeTarget?.userEmail} will lose access to PRO content
              immediately (status → cancelled). This can be repaired by
              granting a fresh membership.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none border-2 border-ink bg-cream font-mono text-xs font-bold uppercase">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-none border-2 border-ink bg-brand font-mono text-xs font-bold uppercase text-ink hover:bg-brand/80"
              onClick={() => {
                const target = revokeTarget;
                setRevokeTarget(null);
                if (target) void patch(target.id, { action: "revoke" }, `Revoked — ${target.userEmail}`);
              }}
            >
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
