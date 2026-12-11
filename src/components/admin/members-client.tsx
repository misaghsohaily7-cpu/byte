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
import { Crown, Search } from "lucide-react";
import type { AdminMemberRow, MembershipStats, PlanView } from "@/lib/repositories/members";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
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
import { AdminEmptyState, AdminErrorCard, AdminLoadingCard } from "@/components/admin/admin-ui";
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

const STATUS_BADGE_VARIANT: Record<string, BadgeProps["variant"]> = {
  active: "solidLeaf",
  expired: "mustard",
};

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

  const fetchMembers = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch("/api/admin/members", { cache: "no-store", signal });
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
    const controller = new AbortController();
    void fetchMembers(controller.signal).then((payload) => {
      if (!controller.signal.aborted) applyMembers(payload);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => { controller.abort(); };
  }, [applyMembers, fetchMembers]);

  /* ---- debounced user search (reuses the admin users API) ---- */
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const term = q.trim();
    if (term.length < 2) return;
    let controller: AbortController | null = null;
    searchTimer.current = setTimeout(() => {
      controller = new AbortController();
      void (async () => {
        try {
          const res = await fetch(`/api/admin/users?q=${encodeURIComponent(term)}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (!res.ok || controller.signal.aborted) return;
          const payload = (await res.json()) as { users: PickerUser[] };
          if (controller.signal.aborted) return;
          setResults(payload.users.slice(0, 6));
          setResultsFor(term);
        } catch {
          /* picker is best-effort */
        }
      })();
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      controller?.abort();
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
      <AdminErrorCard
        message="Members API unreachable — refresh."
        onRetry={() => {
          setLoadFailed(false);
          void load();
        }}
      />
    );
  }
  if (!data) {
    return <AdminLoadingCard label="Loading memberships…" />;
  }

  const expiringSoon = data.rows.filter(
    (r) => r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7,
  );

  return (
    <div className="space-y-4" data-number-locale="latin">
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
          <Surface key={s.label} variant="raised" className="p-3">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
              {s.label}
            </p>
            <p className="mt-1 flex items-center gap-2 font-mono text-2xl font-bold">
              <span aria-hidden className={cn("h-3 w-3 rounded-[2px] border border-border", s.cls)} />
              {String(s.value).padStart(2, "0")}
            </p>
          </Surface>
        ))}
      </div>

      {/* ---------- catalog and launch readiness ---------- */}
      <Surface variant="raised" asChild className="space-y-4 p-4">
        <section>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Plan catalog · Toman</h2>
              <p className="mt-1 font-mono text-[10px] text-ink-soft">Prices are snapshotted into each payment; edits affect only future checkouts.</p>
            </div>
            <Badge variant="muted" size="xs" className="font-mono uppercase">Pro sale needs 2 dossiers + access gates</Badge>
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
                <Badge key={`${item.event}-${item.tier ?? "all"}`} variant="muted" size="xs" className="font-mono">
                  {item.event.replaceAll("_", " ")} {item.tier ? `· ${item.tier}` : ""}: {item.count}
                </Badge>
              ))}
              {data.funnel.length === 0 && <span className="font-mono text-[10px] text-ink-soft">No events yet.</span>}
            </div>
          </div>
        </section>
      </Surface>

      {/* ---------- expiring soon ---------- */}
      {expiringSoon.length > 0 && (
        <Surface variant="raised" className="bg-mustard p-3 text-ink-on-accent">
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
        </Surface>
      )}

      {/* ---------- grant form ---------- */}
      <Surface variant="raised" className="p-4">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <Crown className="h-3.5 w-3.5" aria-hidden /> Grant membership
          <Badge variant="outline" size="xs" className="ml-auto font-mono font-normal text-ink-soft">
            source: manual
          </Badge>
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] md:items-start">
          {/* user picker */}
          <div className="relative">
            <label htmlFor="member-user" className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              user
            </label>
            {selected ? (
              <div className="flex items-center justify-between gap-2 rounded-base border-2 border-border bg-cream px-2.5 py-2 font-mono text-xs shadow-hard-sm">
                <span className="truncate">
                  {selected.email}
                  {selected.name ? ` — ${selected.name}` : ""}
                  <Badge variant="muted" size="xs" className="ml-1.5 font-mono uppercase">
                    {selected.role}
                  </Badge>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setSelected(null)}
                  className="font-mono text-[10px] uppercase"
                >
                  change
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" aria-hidden />
                  <Input
                    id="member-user"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onFocus={() => setPickerFocused(true)}
                    onBlur={() => window.setTimeout(() => setPickerFocused(false), 150)}
                    placeholder="search email or name…"
                    className="bg-cream ps-8 font-mono text-xs"
                    autoComplete="off"
                  />
                </div>
                {pickerFocused && visibleResults.length > 0 && (
                  <Surface variant="raised" asChild className="scrollbar-thin scrollbar-thumb-ink/30 absolute z-10 mt-1 max-h-56 w-full overflow-y-auto p-0">
                    <ul>
                      {visibleResults.map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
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
                  </Surface>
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
              <SelectTrigger className="bg-cream font-mono text-xs">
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
              <SelectTrigger className="bg-cream font-mono text-xs">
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

          <div className="flex items-end md:pt-5">
            <Button
              size="sm"
              disabled={!selected || !planSlug || granting}
              onClick={() => void grant()}
              className="w-full font-mono text-[11px] uppercase md:w-auto"
            >
              {granting ? "GRANTING…" : "GRANT"}
            </Button>
          </div>
        </div>
      </Surface>

      {/* ---------- members table ---------- */}
      <AdminListPagination page={safePage} pageSize={pageSize} total={data.rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="space-y-3 md:hidden" aria-label="Memberships">
        {data.rows.length === 0 && (
          <li>
            <AdminEmptyState message="No memberships yet — grant the first one above." />
          </li>
        )}
        {sliceAdminPage(data.rows, safePage, pageSize).map((r) => {
          const extendable = r.status !== "cancelled" && r.expiresAt !== null;
          return (
            <li key={r.id}>
              <Surface variant="raised" className="min-w-0 space-y-3 p-3">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs font-bold">{r.userEmail}</p>
                    <p className="break-words text-[10px] text-ink-soft">{r.userName ?? "—"} · {r.userRole}</p>
                  </div>
                  <Badge variant={STATUS_BADGE_VARIANT[r.status] ?? "muted"} size="xs" className="shrink-0 font-mono uppercase">
                    {r.status}
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-2 text-xs">
                  <div><dt className="text-[10px] text-ink-soft">Plan</dt><dd className="break-words">{r.planNameEn}</dd></div>
                  <div><dt className="text-[10px] text-ink-soft">Source</dt><dd className="break-words">{r.source}</dd></div>
                  <div><dt className="text-[10px] text-ink-soft">Started</dt><dd>{fmtDate(r.startedAt)}</dd></div>
                  <div><dt className="text-[10px] text-ink-soft">Expiry</dt><dd>{r.expiresAt ? <>{fmtDate(r.expiresAt)}{r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7 && <Badge variant="mustard" size="xs" className="ms-1 font-mono">{r.daysLeft}d</Badge>}</> : <span className="font-bold uppercase text-brand-deep">lifetime</span>}</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  {extendable && (
                    <>
                      <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 30 }, `Extended +30d — ${r.userEmail}`)} className="flex-1 font-mono uppercase">+30d</Button>
                      <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 365 }, `Extended +1y — ${r.userEmail}`)} className="flex-1 font-mono uppercase">+1y</Button>
                    </>
                  )}
                  {r.status !== "cancelled" && (
                    <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => setRevokeTarget(r)} className="flex-1 border-brand-deep font-mono uppercase text-brand-deep hover:bg-brand-deep hover:text-surface">revoke</Button>
                  )}
                </div>
              </Surface>
            </li>
          );
        })}
      </ul>
      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed font-mono text-xs">
        <colgroup><col className="w-[25%]" /><col className="w-[13%]" /><col className="w-[11%]" /><col className="w-[11%]" /><col className="w-[13%]" /><col className="w-[10%]" /><col className="w-[17%]" /></colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>USER</TableHead>
            <TableHead>PLAN</TableHead>
            <TableHead>STATUS</TableHead>
            <TableHead>STARTED</TableHead>
            <TableHead>EXPIRY</TableHead>
            <TableHead>SOURCE</TableHead>
            <TableHead className="text-right">ACTIONS</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="px-3 py-8 text-center text-ink-soft">
                No memberships yet — grant the first one above.
              </TableCell>
            </TableRow>
          )}
          {sliceAdminPage(data.rows, safePage, pageSize).map((r) => {
            const extendable = r.status !== "cancelled" && r.expiresAt !== null;
            return (
              <TableRow key={r.id}>
                <TableCell className="break-words">
                  <div className="break-all text-xs font-bold">{r.userEmail}</div>
                  <div className="break-words text-[10px] text-ink-soft">
                    {r.userName ?? "—"} · {r.userRole}
                  </div>
                </TableCell>
                <TableCell className="break-words text-xs">{r.planNameEn}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_BADGE_VARIANT[r.status] ?? "muted"} size="xs" className="font-mono uppercase">
                    {r.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-[11px]">{fmtDate(r.startedAt)}</TableCell>
                <TableCell className="text-[11px]">
                  {r.expiresAt ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      {fmtDate(r.expiresAt)}
                      {r.status === "active" && r.daysLeft !== null && r.daysLeft <= 7 && (
                        <Badge variant="mustard" size="xs" className="font-mono">{r.daysLeft}d</Badge>
                      )}
                    </span>
                  ) : (
                    <span className="font-bold uppercase text-brand-deep">lifetime</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="muted" size="xs" className="font-mono uppercase">{r.source}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    {extendable && (
                      <>
                        <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 30 }, `Extended +30d — ${r.userEmail}`)} className="font-mono uppercase">+30d</Button>
                        <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => void patch(r.id, { action: "extend", days: 365 }, `Extended +1y — ${r.userEmail}`)} className="font-mono uppercase">+1y</Button>
                      </>
                    )}
                    {r.status !== "cancelled" && (
                      <Button type="button" variant="outline" size="xs" disabled={busyId === r.id} onClick={() => setRevokeTarget(r)} className="border-brand-deep font-mono uppercase text-brand-deep hover:bg-brand-deep hover:text-surface">revoke</Button>
                    )}
                    {r.status === "cancelled" && <span className="text-[10px] text-ink-soft">—</span>}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <AdminListPagination page={safePage} pageSize={pageSize} total={data.rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* ---------- revoke confirm ---------- */}
      <AlertDialog open={revokeTarget !== null} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <AlertDialogContent className="surface-raised">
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
            <AlertDialogCancel className="font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-brand-deep font-mono text-xs uppercase text-cream hover:brightness-110"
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
    <div className="flex items-center justify-between gap-2 rounded-base border border-line bg-cream px-3 py-2 font-mono text-[10px]">
      <span>{label}</span>
      <Badge variant={ready ? "success" : "mustard"} size="xs" className="font-mono">{value}</Badge>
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
    <Surface variant="flat" className="p-3 shadow-hard-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-sm font-bold">{nameEn}</p>
          <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">{plan.accessLevel} · {plan.interval}</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 font-mono text-[10px] font-bold uppercase has-[:disabled]:cursor-not-allowed">
          <Switch
            size="sm"
            checked={active}
            disabled={legacy || saving}
            onCheckedChange={setActive}
          />
          <span>{active ? "listed" : "off"}</span>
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
            className="mt-1 h-9 bg-cream font-mono text-xs"
          />
        </label>
        <Button variant="outline" size="sm" onClick={() => void save()} disabled={legacy || saving} className="font-mono text-[10px] uppercase">
          {saving ? "SAVING…" : "SAVE"}
        </Button>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Plan name · فارسی
          <Input value={nameFa} onChange={(event) => setNameFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={100} className="mt-1 h-9 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Plan name · English
          <Input value={nameEn} onChange={(event) => setNameEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={100} className="mt-1 h-9 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Description · فارسی
          <Textarea value={descriptionFa} onChange={(event) => setDescriptionFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={500} rows={2} className="mt-1 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Description · English
          <Textarea value={descriptionEn} onChange={(event) => setDescriptionEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={500} rows={2} className="mt-1 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Badge · فارسی
          <Input value={badgeFa} onChange={(event) => setBadgeFa(event.target.value)} disabled={legacy} dir="rtl" maxLength={40} className="mt-1 h-9 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Badge · English
          <Input value={badgeEn} onChange={(event) => setBadgeEn(event.target.value)} disabled={legacy} dir="ltr" maxLength={40} className="mt-1 h-9 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Card order
          <Input type="number" min={0} max={1000} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} disabled={legacy} className="mt-1 h-9 bg-cream font-mono text-xs" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Included features · فارسی (one per line)
          <Textarea value={featuresFa} onChange={(event) => setFeaturesFa(event.target.value)} disabled={legacy} dir="rtl" rows={4} className="mt-1 bg-cream font-sans text-sm" />
        </label>
        <label className="font-mono text-[9px] font-bold uppercase text-ink-soft">Included features · English (one per line)
          <Textarea value={featuresEn} onChange={(event) => setFeaturesEn(event.target.value)} disabled={legacy} dir="ltr" rows={4} className="mt-1 bg-cream font-sans text-sm" />
        </label>
      </div>
      {(legacy || (plan.accessLevel === "pro" && !readiness.proReady) || message) && (
        <p className="mt-2 font-mono text-[9px] text-ink-soft">
          {message || (legacy ? "Legacy/lifetime record retained for existing memberships; not for new sales." : "STUDIO can be listed; sale remains blocked until launch checks pass.")}
        </p>
      )}
    </Surface>
  );
}
