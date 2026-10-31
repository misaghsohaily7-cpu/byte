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
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type PickerUser = { id: string; email: string; name: string | null; role: string };

type MembersPayload = {
  rows: AdminMemberRow[];
  stats: MembershipStats;
  plans: PlanView[];
  audit: Array<{ id: string; action: string; actorEmail: string | null; createdAt: string }>;
  funnel: Array<{ event: string; tier: string | null; count: number }>;
  readiness: { clubDossiers: number; proDossiers: number; freeSamples: number; gatingEnabled: boolean; clubReady: boolean; proReady: boolean; proToolsReady: boolean };
};

const DURATIONS = [
  { value: "30", label: "30 days" },
  { value: "365", label: "1 year" },
  { value: "lifetime", label: "lifetime" },
] as const;

function statusChipClass(status: AdminMemberRow["status"]): string {
  if (status === "active") return "bg-leaf-deep text-surface";
  if (status === "expired") return "bg-mustard text-ink-on-accent";
  return "bg-surface-dim text-ink-soft";
}

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("en-US") : "—";
}

export function MembersClient() {
  const { toast } = useToast();
  const [data, setData] = useState<MembersPayload | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const safePage = Math.min(page, Math.max(1, Math.ceil((data?.rows.length ?? 0) / pageSize)));

  /* ---- grant form ---- */
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickerUser[]>([]);
  const [resultsFor, setResultsFor] = useState("");
  const [selected, setSelected] = useState<PickerUser | null>(null);
  const [planSlug, setPlanSlug] = useState("");
  const [duration, setDuration] = useState<string>("30");
  const [granting, setGranting] = useState(false);
  const [pickerFocused, setPickerFocused] = useState(false);

  /* ---- revoke modal ---- */
  const [revokeTarget, setRevokeTarget] = useState<AdminMemberRow | null>(null);
  const visibleResults = q.trim().length >= 2 && resultsFor === q.trim() ? results : [];

  const fetchMembers = useCallback(async () => {
    const res = await fetch("/api/admin/members", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json() as MembersPayload;
  }, []);

  const applyMembers = useCallback((payload: MembersPayload) => {
      setData(payload);
      setLoadFailed(false);
      setPlanSlug((prev) => prev || payload.plans[0]?.slug || "");
  }, []);

  const load = useCallback(async () => {
    try {
      applyMembers(await fetchMembers());
    } catch {
      setLoadFailed(true);
    }
  }, [applyMembers, fetchMembers]);

  useEffect(() => {
    let alive = true;
    void fetchMembers().then((payload) => {
      if (alive) applyMembers(payload);
    }).catch(() => {
      if (alive) setLoadFailed(true);
    });
    return () => { alive = false; };
  }, [applyMembers, fetchMembers]);

  /* ---- debounced user search (reuses the admin users API) ---- */
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const term = q.trim();
    if (term.length < 2) return;
    searchTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/admin/users?q=${encodeURIComponent(term)}`, {
            cache: "no-store",
          });
          if (!res.ok) return;
          const payload = (await res.json()) as { users: PickerUser[] };
          setResults(payload.users.slice(0, 6));
          setResultsFor(term);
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
      <div className="flex items-center gap-2 surface-raised p-4 font-mono text-xs font-bold text-brand">
        <ShieldAlert className="h-4 w-4" aria-hidden /> Members API unreachable — refresh.
      </div>
    );
  }
  if (!data) {
    return (
      <div aria-busy="true" className="surface-raised p-4 font-mono text-xs text-ink-soft">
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
      <div className="grid gap-3 sm:grid-cols-5">
        {(
          [
            { label: "ACTIVE", value: data.stats.active, cls: "bg-leaf" },
            { label: "SCHEDULED", value: data.stats.scheduled, cls: "bg-surface-dim" },
            { label: "EXPIRED", value: data.stats.expired, cls: "bg-mustard" },
            { label: "CANCELLED", value: data.stats.cancelled, cls: "bg-surface-dim" },
            { label: "TOTAL", value: data.stats.total, cls: "bg-cream" },
          ] as const
        ).map((s) => (
          <div key={s.label} className="surface-raised-sm p-3">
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

      {/* ---------- catalog and launch readiness ---------- */}
      <section className="surface-raised space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Plan catalog · Toman</h2>
            <p className="mt-1 font-mono text-[10px] text-ink-soft">Prices are snapshotted into each payment; edits affect only future checkouts.</p>
          </div>
          <span className="border border-ink bg-surface-dim px-2 py-1 font-mono text-[10px] font-bold uppercase">Pro sale needs 2 dossiers + access gates</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <ReadinessStat label="Club dossiers" value={`${data.readiness.clubDossiers}/6`} ready={data.readiness.clubDossiers >= 6} />
          <ReadinessStat label="Free samples" value={`${data.readiness.freeSamples}/2`} ready={data.readiness.freeSamples >= 2} />
          <ReadinessStat label="Pro dossiers" value={`${data.readiness.proDossiers}/2`} ready={data.readiness.proDossiers >= 2} />
          <ReadinessStat label="Pro tools" value={data.readiness.proToolsReady ? "READY" : "OFF"} ready={data.readiness.proToolsReady} />
          <ReadinessStat label="Access gates" value={data.readiness.gatingEnabled ? "ON" : "OFF"} ready={data.readiness.gatingEnabled} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {data.plans.map((plan) => (
            <MembershipPlanRow key={`${plan.id}:${plan.currency}:${plan.priceAmount}:${plan.isActive}`} plan={plan} readiness={data.readiness} onSaved={load} />
          ))}
        </div>
        <div className="border-t border-line pt-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Checkout funnel · last 30 days</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.funnel.map((item) => (
              <span key={`${item.event}-${item.tier ?? "all"}`} className="border border-line bg-cream px-2 py-1 font-mono text-[10px]">
                {item.event.replaceAll("_", " ")} {item.tier ? `· ${item.tier}` : ""}: {item.count}
              </span>
            ))}
            {data.funnel.length === 0 && <span className="font-mono text-[10px] text-ink-soft">No events yet.</span>}
          </div>
        </div>
      </section>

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
      <div className="surface-raised p-4">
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
                  className="border border-ink bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold hover:bg-mustard hover:text-ink-on-accent"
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
                {pickerFocused && visibleResults.length > 0 && (
                  <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto surface-raised scrollbar-thin scrollbar-thumb-ink/30">
                    {visibleResults.map((u) => (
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
      <AdminListPagination page={safePage} pageSize={pageSize} total={data.rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="hidden" aria-label="Memberships">
        {data.rows.length === 0 && <li className="surface-raised p-5 text-center font-mono text-xs text-ink-soft">No memberships yet — grant the first one above.</li>}
        {sliceAdminPage(data.rows, safePage, pageSize).map((r) => {
          const extendable = r.status !== "cancelled" && r.expiresAt !== null;
          return <li key={r.id} className="surface-raised-sm min-w-0 space-y-3 p-3">
            <div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-all font-mono text-xs font-bold">{r.userEmail}</p><p className="break-words text-[10px] text-ink-soft">{r.userName ?? "—"} · {r.userRole}</p></div><span className={cn("shrink-0 border border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase", statusChipClass(r.status))}>{r.status}</span></div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs"><div><dt className="text-[10px] text-ink-soft">Plan</dt><dd className="break-words">{r.planNameEn}</dd></div><div><dt className="text-[10px] text-ink-soft">Source</dt><dd className="break-words">{r.source}</dd></div><div><dt className="text-[10px] text-ink-soft">Started</dt><dd>{fmtDate(r.startedAt)}</dd></div><div><dt className="text-[10px] text-ink-soft">Expiry</dt><dd>{r.expiresAt ? <>{fmtDate(r.expiresAt)}{r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7 && <span className="ms-1 bg-mustard px-1 py-px text-[9px] font-bold">{r.daysLeft}d</span>}</> : <span className="font-bold uppercase text-brand-deep">lifetime</span>}</dd></div></dl>
            <div className="flex flex-wrap gap-2">{extendable && <><button type="button" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 30 }, `Extended +30d — ${r.userEmail}`)} className="min-h-9 flex-1 border border-ink bg-cream px-2 text-[10px] font-bold uppercase hover:bg-mustard disabled:opacity-40">+30d</button><button type="button" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 365 }, `Extended +1y — ${r.userEmail}`)} className="min-h-9 flex-1 border border-ink bg-cream px-2 text-[10px] font-bold uppercase hover:bg-mustard disabled:opacity-40">+1y</button></>}{r.status !== "cancelled" && <button type="button" disabled={busyId === r.id} onClick={() => setRevokeTarget(r)} className="min-h-9 flex-1 border border-ink bg-surface-dim px-2 text-[10px] font-bold uppercase text-brand hover:bg-brand-deep hover:text-cream disabled:opacity-40">revoke</button>}</div>
          </li>;
        })}
      </ul>
      <div className="min-w-0 surface-raised">
          <table className="w-full table-fixed border-collapse font-mono text-xs">
            <colgroup><col className="w-[36%] sm:w-[25%]" /><col className="w-[16%] sm:w-[13%]" /><col className="w-[14%] sm:w-[11%]" /><col className="hidden sm:table-column sm:w-[11%]" /><col className="w-[16%] sm:w-[13%]" /><col className="hidden sm:table-column sm:w-[10%]" /><col className="w-[18%] sm:w-[17%]" /></colgroup>
            <thead className="bg-ink text-cream">
              <tr>
                {["USER", "PLAN", "STATUS", "STARTED", "EXPIRY", "SOURCE", "ACTIONS"].map((h) => (
                    <th key={h} className={cn("border-b-2 border-ink px-1 py-2 text-left font-bold uppercase tracking-wider sm:px-3", (h === "STARTED" || h === "SOURCE") && "hidden sm:table-cell", h === "ACTIONS" && "text-[8px] sm:text-[10px]")}>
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
              {sliceAdminPage(data.rows, safePage, pageSize).map((r) => {
                const extendable = r.status !== "cancelled" && r.expiresAt !== null;
                return (
                  <tr key={r.id} className="border-b border-line last:border-b-0">
                    <td className="break-words px-1 py-2 sm:px-3">
                      <div className="break-all font-bold text-[9px] sm:text-xs">{r.userEmail}</div>
                      <div className="break-words text-[8px] text-ink-soft sm:text-[10px]">
                        {r.userName ?? "—"} · {r.userRole}
                      </div>
                    </td>
                    <td className="break-words px-1 py-2 text-[9px] sm:px-2 sm:text-xs">{r.planNameEn}</td>
                    <td className="px-1 py-2 sm:px-2">
                      <span className={cn("break-all border border-ink px-0.5 py-0.5 text-[8px] font-bold uppercase leading-tight sm:px-1.5 sm:text-[10px]", statusChipClass(r.status))}>
                        {r.status}
                      </span>
                    </td>
                    <td className="hidden px-2 py-2 text-[11px] sm:table-cell">{fmtDate(r.startedAt)}</td>
                    <td className="px-1 py-2 text-[9px] sm:px-2 sm:text-[11px]">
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
                    <td className="hidden px-2 py-2 sm:table-cell">
                      <span className="border border-ink bg-surface-dim px-1.5 py-0.5 text-[9px] font-bold uppercase">
                        {r.source}
                      </span>
                    </td>
                    <td className="px-1 py-2 sm:px-2">
                      <div className="grid grid-cols-1 items-start gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
                        {extendable && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void patch(r.id, { action: "extend", days: 30 }, `Extended +30d — ${r.userEmail}`)}
                              className="border border-ink bg-cream px-1.5 py-0.5 text-[10px] font-bold uppercase hover:bg-mustard hover:text-ink-on-accent disabled:opacity-40"
                            >
                              +30d
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void patch(r.id, { action: "extend", days: 365 }, `Extended +1y — ${r.userEmail}`)}
                              className="border border-ink bg-cream px-1.5 py-0.5 text-[10px] font-bold uppercase hover:bg-mustard hover:text-ink-on-accent disabled:opacity-40"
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
                            className="border border-ink bg-surface-dim px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand hover:bg-brand-deep hover:text-cream disabled:opacity-40"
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
      <AdminListPagination page={safePage} pageSize={pageSize} total={data.rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* ---------- revoke confirm ---------- */}
      <AlertDialog open={revokeTarget !== null} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <AlertDialogContent className="rounded-none surface-raised">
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
              className="rounded-none border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase text-cream hover:brightness-110"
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

function ReadinessStat({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border border-line bg-cream px-3 py-2 font-mono text-[10px]">
      <span>{label}</span>
      <span className={cn("border border-ink px-1.5 py-0.5 font-bold", ready ? "bg-leaf" : "bg-mustard")}>{value}</span>
    </div>
  );
}

function MembershipPlanRow({
  plan,
  readiness,
  onSaved,
}: {
  plan: PlanView;
  readiness: MembersPayload["readiness"];
  onSaved: () => Promise<void>;
}) {
  const [price, setPrice] = useState(String(plan.currency === "IRR" ? Math.round(plan.priceAmount / 10) : plan.priceAmount));
  const [active, setActive] = useState(plan.isActive);
  const [nameFa, setNameFa] = useState(plan.nameFa);
  const [nameEn, setNameEn] = useState(plan.nameEn);
  const [descriptionFa, setDescriptionFa] = useState(plan.descriptionFa);
  const [descriptionEn, setDescriptionEn] = useState(plan.descriptionEn);
  const [badgeFa, setBadgeFa] = useState(plan.badgeFa ?? "");
  const [badgeEn, setBadgeEn] = useState(plan.badgeEn ?? "");
  const [sortOrder, setSortOrder] = useState(String(plan.sortOrder));
  const [featuresFa, setFeaturesFa] = useState(plan.featuresFa.join("\n"));
  const [featuresEn, setFeaturesEn] = useState(plan.featuresEn.join("\n"));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const legacy = plan.currency !== "IRT" || plan.interval === "lifetime";

  async function save() {
    const priceToman = Number(price.replace(/,/g, ""));
    if (!Number.isInteger(priceToman) || priceToman < 10_000) {
      setMessage("Enter a valid Toman price (minimum 10,000).");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/membership-plans/${encodeURIComponent(plan.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priceToman,
          isActive: active,
          nameFa,
          nameEn,
          descriptionFa,
          descriptionEn,
          badgeFa: badgeFa.trim() || null,
          badgeEn: badgeEn.trim() || null,
          sortOrder: Number(sortOrder) || 0,
          featuresFa: featuresFa.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
          featuresEn: featuresEn.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
        }),
      });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? String(response.status));
      setMessage("Saved.");
      await onSaved();
    } catch (error) {
      setMessage(error instanceof Error && error.message === "pro_tools_not_ready"
        ? "Pro stays off until its dossiers and access gates are ready."
        : "Could not save this plan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-2 border-ink bg-surface p-3 shadow-hard-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-sm font-bold">{nameEn}</p>
          <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">{plan.accessLevel} · {plan.interval}</p>
        </div>
        <label className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase">
          <input
            type="checkbox"
            checked={active}
            disabled={legacy || saving}
            onChange={(event) => setActive(event.target.checked)}
            className="h-4 w-4 accent-[var(--brand)]"
          />
          {active ? "listed" : "off"}
        </label>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <label className="flex-1 font-mono text-[10px] font-bold uppercase text-ink-soft">
          price · toman
          <Input
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            disabled={legacy}
            inputMode="numeric"
            className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-mono text-xs text-ink"
          />
        </label>
        <RetroButton tone="secondary" onClick={() => void save()} disabled={legacy || saving} className="h-9 px-3 font-mono text-[10px]">
          {saving ? "SAVING…" : "SAVE"}
        </RetroButton>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Plan name · فارسی
          <Input value={nameFa} onChange={(event) => setNameFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={100} className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Plan name · English
          <Input value={nameEn} onChange={(event) => setNameEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={100} className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Description · فارسی
          <textarea value={descriptionFa} onChange={(event) => setDescriptionFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={500} rows={2} className="mt-1 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Description · English
          <textarea value={descriptionEn} onChange={(event) => setDescriptionEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={500} rows={2} className="mt-1 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Badge · فارسی
          <Input value={badgeFa} onChange={(event) => setBadgeFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={40} className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Badge · English
          <Input value={badgeEn} onChange={(event) => setBadgeEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={40} className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Card order
          <Input type="number" min={0} max={1000} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} disabled={legacy} className="mt-1 h-9 rounded-none border-2 border-ink bg-cream font-mono text-xs text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Included features · فارسی (one per line)
          <textarea value={featuresFa} onChange={(event) => setFeaturesFa(event.target.value)} disabled={legacy} dir="rtl" rows={4} className="mt-1 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Included features · English (one per line)
          <textarea value={featuresEn} onChange={(event) => setFeaturesEn(event.target.value)} disabled={legacy} dir="ltr" rows={4} className="mt-1 w-full border-2 border-ink bg-cream p-2 font-sans text-sm text-ink" />
        </label>
      </div>
      {(legacy || (plan.accessLevel === "pro" && !readiness.proReady) || message) && (
        <p className="mt-2 font-mono text-[9px] text-ink-soft">
          {message || (legacy ? "Legacy/lifetime record retained for existing memberships; not for new sales." : "STUDIO can be listed; sale remains blocked until launch checks pass.")}
        </p>
      )}
    </div>
  );
}
