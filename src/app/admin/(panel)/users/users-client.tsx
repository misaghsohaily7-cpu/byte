"use client";

/**
 * UsersClient (R4a/B7) — searchable table with ROLE FILTER, isActive
 * switches, per-row actions (Edit profile / Reset password / Delete =
 * SOFT deactivate) and the create-account dialog with auto-generated
 * password + copy button. Admin-only (the page's server gate already
 * checked; the APIs re-check independently).
 *
 * Search is server-side (?q=, 250ms debounce); the role filter is
 * client-side over the loaded list. Write responses update local state
 * from the server payload — the table always shows server truth.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, LoaderCircle, Pencil, Search, UserPlus, UserX } from "lucide-react";
import { useSession } from "next-auth/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /* I1 — influencer surface (nullable for everyone else) */
  instagramHandle?: string | null;
  isVerified?: boolean;
  verifiedAt?: string | null;
  handleCheckResult?: string | null;
  referralCount?: number;
  activityTier?: string;
};

type RoleFilter = "all" | "admin" | "editor" | "influencer" | "staff" | "user";
type TierFilter = "all" | "bronze" | "silver" | "gold" | "platinum";

const TIER_CHIP: Record<string, string> = {
  bronze: "border-ink bg-[#b06a3b]/20 text-[#7a4a25]",
  silver: "border-ink bg-line text-ink",
  gold: "border-ink bg-mustard text-ink",
  platinum: "border-ink bg-brand text-surface",
};
const TIER_FILTERS: TierFilter[] = ["all", "bronze", "silver", "gold", "platinum"];

const ROLE_BADGE: Record<string, string> = {
  admin: "border-ink bg-brand text-surface",
  editor: "border-ink bg-leaf text-ink",
  influencer: "border-ink bg-crust text-cream",
  staff: "border-ink bg-mustard text-ink",
  user: "border-ink bg-surface-dim text-ink-soft",
};

const ROLE_OPTIONS = ["admin", "editor", "influencer", "user"] as const;
const FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "admin", label: "Admins" },
  { value: "editor", label: "Editors" },
  { value: "influencer", label: "Creators" },
  { value: "staff", label: "Staff" },
  { value: "user", label: "Users" },
];

export function UsersClient({ initialUsers }: { initialUsers: UserRow[] }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [loading, setLoading] = useState(false);

  // role/active confirm state
  const [pending, setPending] = useState<{ user: UserRow; role?: string; isActive?: boolean } | null>(null);
  const [patchBusy, setPatchBusy] = useState(false);

  // delete (soft) confirm state
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // reset-password dialog + generated password reveal
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);
  const [revealPw, setRevealPw] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // create-account dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cPassword, setCPassword] = useState("");
  const [cRole, setCRole] = useState<string>("editor");
  const [showPw, setShowPw] = useState(false);

  const meId = session?.user?.id ?? null;

  const refresh = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      if (res.status === 403 || res.status === 401) {
        toast({ title: "Access lost", description: "Admin role required — re-sign in.", variant: "destructive" });
        return;
      }
      const data = (await res.json()) as { users?: UserRow[] };
      setUsers(data.users ?? []);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // debounced server-side search
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      void refresh(query);
    }, 250);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [query, refresh]);

  const filtered = useMemo(
    () =>
      users
        .filter((u) => roleFilter === "all" || u.role === roleFilter)
        .filter((u) => tierFilter === "all" || (u.activityTier ?? "bronze") === tierFilter),
    [users, roleFilter, tierFilter],
  );

  const selfRoleNote = useMemo(
    () => "Your own role cannot be changed from here (self-lockout guard).",
    [],
  );

  async function confirmPending() {
    if (!pending) return;
    setPatchBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${pending.user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(pending.role !== undefined ? { role: pending.role } : {}),
          ...(pending.isActive !== undefined ? { isActive: pending.isActive } : {}),
        }),
      });
      const data = (await res.json()) as { user?: UserRow; error?: string };
      if (res.ok && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
        toast({ title: "User updated", description: `${data.user.email} → ${data.user.role}${data.user.isActive ? "" : " · deactivated"}` });
      } else {
        showPatchError(data.error ?? String(res.status));
      }
    } finally {
      setPatchBusy(false);
      setPending(null);
    }
  }

  async function onDeleteUser() {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await res.json()) as { user?: UserRow; error?: string };
      if (res.ok && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
        toast({
          title: "Account deactivated",
          description: `${data.user.email} is soft-deleted (isActive=false) — sessions invalidated.`,
        });
      } else {
        showPatchError(data.error ?? String(res.status));
      }
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  function showPatchError(code: string) {
    const text: Record<string, string> = {
      last_admin: "Refused — the LAST ACTIVE admin cannot be demoted/deactivated.",
      self_role_change: "You cannot change your own role.",
      self_deactivate: "You cannot deactivate your own account.",
      forbidden: "Admin role required.",
      invalid_input: "Check the values.",
    };
    toast({ title: "Action failed", description: text[code] ?? `Error ${code}`, variant: "destructive" });
  }

  async function onResetPassword(u: UserRow) {
    if (resetBusyId) return;
    setResetBusyId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/reset-password`, { method: "POST" });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        generatedPassword?: string;
        error?: string;
      };
      if (!res.ok || payload.error) {
        showPatchError(payload.error ?? String(res.status));
        return;
      }
      if (payload.generatedPassword) {
        setRevealPw({ email: u.email, password: payload.generatedPassword });
        setCopied(false);
        toast({ title: "Password reset", description: "Show and copy the generated password below." });
      } else {
        toast({ title: "Password reset", description: `${u.email}'s password was replaced — their sessions were invalidated.` });
      }
    } finally {
      setResetBusyId(null);
    }
  }

  function onToggleActive(u: UserRow, next: boolean) {
    if (next === u.isActive) return;
    setPending({ user: u, isActive: next });
  }

  async function onCopyPassword() {
    if (!revealPw) return;
    try {
      await navigator.clipboard.writeText(revealPw.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Copied", description: "Generated password copied to the clipboard." });
    } catch {
      toast({ title: "Copy failed", description: "Select and copy it manually.", variant: "destructive" });
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName.trim(),
          email: cEmail.trim(),
          password: cPassword.trim() || undefined,
          role: cRole,
        }),
      });
      const data = (await res.json()) as { user?: UserRow; generatedPassword?: string; error?: string };
      if (res.status === 201 && data.user) {
        setUsers((prev) => [...prev, data.user!]);
        setCreateOpen(false);
        setCName(""); setCEmail(""); setCPassword(""); setCRole("editor");
        if (data.generatedPassword) {
          setRevealPw({ email: data.user.email, password: data.generatedPassword });
          setCopied(false);
        }
        toast({
          title: "Account created",
          description: data.generatedPassword
            ? "A strong password was generated — copy it below before closing."
            : `${data.user.email} holds the ${data.user.role} role now.`,
        });
      } else {
        const text: Record<string, string> = {
          email_taken: "That email is already registered.",
          invalid_input: "Check fields — name ≥2, valid email, password ≥8.",
        };
        setCreateError(text[data.error ?? ""] ?? `Error ${res.status}`);
      }
    } finally {
      setCreateBusy(false);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Users</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            accounts · roles · active state
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          <UserPlus className="h-4 w-4" aria-hidden /> Add user
        </Button>
      </div>

      {/* search + role filter */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search email or name…"
            aria-label="Search users"
            className="h-10 border-2 border-ink bg-surface pl-9 font-mono text-sm shadow-hard-sm"
          />
          {loading && (
            <LoaderCircle className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-soft" aria-hidden />
          )}
        </div>
          <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as RoleFilter)}>
          <SelectTrigger aria-label="Filter by role"
            className="h-10 w-full border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            {FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value} className="uppercase">{f.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* I8 — activity-tier filter */}
        <Select value={tierFilter} onValueChange={(v) => setTierFilter(v as TierFilter)}>
          <SelectTrigger aria-label="Filter by activity tier"
            className="h-10 w-full border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            {TIER_FILTERS.map((t) => (
              <SelectItem key={t} value={t} className="uppercase">{t === "all" ? "All tiers" : t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* table */}
      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">User accounts with role and active management</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Name</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Email</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest lg:table-cell">Creator</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Role</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Active</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">Since</th>
                <th scope="col" className="px-4 py-2.5 text-right font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
          </table>
        </div>
        <div className="max-h-[28rem] overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 font-mono text-xs text-ink-soft">
                    No accounts match “{query}”.
                  </td>
                </tr>
              )}
              {filtered.map((u) => {
                const isSelf = u.id === meId;
                return (
                  <tr key={u.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                    <td className="px-4 py-2.5">
                      <span className={cn("font-semibold", !u.isActive && "text-ink-soft line-through")}>{u.name ?? "—"}</span>
                      {isSelf && (
                        <span className="ml-2 border border-ink px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest">
                          you
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{u.email}</td>
                    <td className="hidden px-4 py-2.5 lg:table-cell">
                      {u.instagramHandle ? (
                        <span className="inline-flex flex-wrap items-center gap-1 font-mono text-[10px] text-ink-soft">
                          <span dir="ltr">@{u.instagramHandle}</span>
                          {u.isVerified && (
                            <span className="border border-ink bg-leaf/20 px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest text-leaf-deep">
                              verified
                            </span>
                          )}
                          {u.isVerified && u.verifiedAt && (
                            <span className="font-mono text-[8px] text-ink-soft">{u.verifiedAt.slice(0, 10)}</span>
                          )}
                          {!u.isVerified && u.handleCheckResult && (
                            <span
                              title="automated Instagram handle check"
                              className={
                                u.handleCheckResult === "found"
                                  ? "border border-leaf-deep px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest text-leaf-deep"
                                  : "border border-line px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft"
                              }
                            >
                              {u.handleCheckResult}
                            </span>
                          )}
                          {(u.referralCount ?? 0) > 0 && (
                            <span
                              title="successful referrals"
                              className="border border-ink bg-mustard px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest text-ink"
                            >
                              🎁 {u.referralCount}
                            </span>
                          )}
                          {u.role === "influencer" && (
                            <span
                              title="activity tier"
                              className={`border px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest ${TIER_CHIP[u.activityTier ?? "bronze"] ?? TIER_CHIP.bronze}`}
                            >
                              {u.activityTier ?? "bronze"}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-ink-soft/50">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {isSelf ? (
                        <span title={selfRoleNote}>
                          <span className={cn("inline-block border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", ROLE_BADGE[u.role] ?? ROLE_BADGE.user)}>
                            {u.role}
                          </span>
                        </span>
                      ) : (
                        <Select
                          value={u.role}
                          onValueChange={(role) => {
                            if (role !== u.role) setPending({ user: u, role });
                          }}
                        >
                          <SelectTrigger
                            aria-label={`Role for ${u.email}`}
                            className={cn("h-8 w-28 border-2 font-mono text-[10px] font-bold uppercase tracking-widest", ROLE_BADGE[u.role] ?? ROLE_BADGE.user)}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="border-2 border-ink font-mono text-xs">
                            {ROLE_OPTIONS.map((r) => (
                              <SelectItem key={r} value={r} className="uppercase">
                                {r}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Switch
                        checked={u.isActive}
                        onCheckedChange={(v) => onToggleActive(u, v)}
                        disabled={isSelf}
                        aria-label={`Active for ${u.email}`}
                        className={!u.isActive ? "data-[state=unchecked]:opacity-40" : undefined}
                      />
                    </td>
                    <td className="hidden px-4 py-2.5 font-mono text-[10px] text-ink-soft md:table-cell">
                      {u.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {u.role !== "user" && (
                          <a
                            href={`/admin/users/${encodeURIComponent(u.id)}/edit`}
                            aria-label={`Edit author profile for ${u.email}`}
                            className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void onResetPassword(u)}
                          disabled={resetBusyId !== null}
                          aria-label={`Reset password for ${u.email}`}
                          title="Reset password (auto-generated + copied)"
                          className="border border-line p-1.5 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30"
                        >
                          {resetBusyId === u.id ? (
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          disabled={deleteBusy || u.isActive === false}
                          aria-label={`Delete (soft-deactivate) ${u.email}`}
                          title="Delete = soft-deactivate (isActive=false)"
                          className="border border-line p-1.5 text-brand hover:border-brand disabled:opacity-30"
                        >
                          <UserX className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* role/active CONFIRM MODAL */}
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Confirm change?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pending?.user.email}:{" "}
              {pending?.role !== undefined && (
                <>
                  role <strong className="text-ink">{pending?.user.role}</strong> →{" "}
                  <strong className="text-ink">{pending?.role}</strong>
                </>
              )}
              {pending?.isActive !== undefined && pending?.role === undefined && (
                <>
                  active{" "}
                  <strong className="text-ink">{pending?.isActive ? "ON" : "OFF"}</strong> — their
                  sessions are invalidated.
                </>
              )}
              . Takes effect on their next sign-in (JWT sessions carry the snapshot).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmPending();
              }}
              disabled={patchBusy}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {patchBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DELETE (soft) CONFIRM MODAL */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Soft-delete account?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {deleteTarget?.email} will be <strong className="text-ink">deactivated</strong>{" "}
              (isActive=false) — the row stays, sign-in is refused and sessions
              are invalidated. No data is removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void onDeleteUser();
              }}
              disabled={deleteBusy}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {deleteBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* GENERATED-PASSWORD REVEAL */}
      <Dialog open={!!revealPw} onOpenChange={(o) => !o && setRevealPw(null)}>
        <DialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              New password
            </DialogTitle>
          </DialogHeader>
          <p className="font-mono text-xs leading-relaxed text-ink-soft">
            For <strong className="text-ink">{revealPw?.email}</strong>. This is shown ONCE —
            copy it now.
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate border-2 border-ink bg-cream px-3 py-2 font-mono text-sm font-bold">
              {revealPw?.password}
            </code>
            <Button
              type="button"
              onClick={onCopyPassword}
              aria-label="Copy password"
              className="min-h-[36px] border-2 border-ink bg-cream font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm hover:bg-surface-dim"
            >
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CREATE-ACCOUNT DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              New account
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3" aria-label="Create account">
            <div className="space-y-1">
              <Label htmlFor="uc-name" className="font-mono text-[10px] uppercase tracking-wider">Display name</Label>
              <Input id="uc-name" value={cName} onChange={(e) => setCName(e.target.value)} required minLength={2} maxLength={40}
                className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-email" className="font-mono text-[10px] uppercase tracking-wider">Email</Label>
              <Input id="uc-email" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} required
                className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-password" className="font-mono text-[10px] uppercase tracking-wider">
                Password (optional — empty generates one)
              </Label>
              <div className="relative">
                <Input id="uc-password" type={showPw ? "text" : "password"} value={cPassword} onChange={(e) => setCPassword(e.target.value)}
                  minLength={8} maxLength={72} autoComplete="new-password"
                  className="h-9 border-2 border-ink bg-cream pr-9 font-mono text-sm" />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-role" className="font-mono text-[10px] uppercase tracking-wider">Role</Label>
              <Select value={cRole} onValueChange={setCRole}>
                <SelectTrigger id="uc-role" aria-label="Account role"
                  className="h-9 w-full border-2 border-ink bg-cream font-mono text-xs font-bold uppercase tracking-widest">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-2 border-ink font-mono text-xs">
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r} className="uppercase">{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {createError && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-mono text-xs text-brand-deep">
                {createError}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={createBusy}
                className="h-9 w-full border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
                {createBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
