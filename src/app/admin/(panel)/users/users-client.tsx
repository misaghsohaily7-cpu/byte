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
import Link from "next/link";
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
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type UserRow = {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  role: string;
  creatorEnabled: boolean;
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
  /** Partner is a separate business relationship, not a User.role value. */
  partner: { businessName: string; status: string } | null;
};

type RoleFilter = "all" | "admin" | "editor" | "creator" | "staff" | "user" | "partner";
type TierFilter = "all" | "bronze" | "silver" | "gold" | "platinum";

const TIER_CHIP: Record<string, string> = {
  bronze: "border-ink bg-bronze/20 text-ink",
  silver: "border-ink bg-line text-ink",
  gold: "border-ink bg-mustard text-ink-on-accent",
  platinum: "border-ink bg-brand-deep text-surface",
};
const TIER_FILTERS: TierFilter[] = ["all", "bronze", "silver", "gold", "platinum"];
const PARTNER_STATUS_BADGE: Record<string, string> = {
  approved: "border-leaf-deep bg-leaf/10 text-leaf-deep",
  pending: "border-mustard bg-mustard/20 text-crust",
  rejected: "border-brand bg-brand/10 text-brand-deep",
  suspended: "border-brand bg-brand/10 text-brand-deep",
};

const ROLE_BADGE: Record<string, string> = {
  admin: "border-ink bg-brand-deep text-surface",
  editor: "border-ink bg-leaf-deep text-surface",
  staff: "border-ink bg-mustard text-ink-on-accent",
  user: "border-ink bg-surface-dim text-ink-soft",
};

const ROLE_OPTIONS = ["admin", "editor", "user"] as const;
const CREATE_ROLE_OPTIONS = ["editor", "user"] as const;
const FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "admin", label: "Admins" },
  { value: "editor", label: "Editors" },
  { value: "creator", label: "Creators" },
  { value: "partner", label: "Partners" },
  { value: "staff", label: "Staff" },
  { value: "user", label: "Users" },
];

function PartnerBadge({ partner }: { partner: UserRow["partner"] }) {
  if (!partner) return null;
  return (
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
      <span
        title={partner.businessName}
        className="max-w-40 truncate border border-line bg-surface-dim px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-ink"
      >
        Partner · {partner.businessName}
      </span>
      <span className={cn(
        "border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest",
        PARTNER_STATUS_BADGE[partner.status] ?? "border-line bg-surface-dim text-ink-soft",
      )}>
        {partner.status}
      </span>
    </div>
  );
}

function UserIdentity({ user, isSelf = false }: { user: UserRow; isSelf?: boolean }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("truncate font-semibold", !user.isActive && "text-ink-soft line-through")}>
          {user.name ?? "—"}
        </span>
        {isSelf && <span className="border border-ink px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest">you</span>}
      </div>
      <p className="truncate font-mono text-[10px] text-ink-soft">{user.email}</p>
      <p dir="ltr" className="truncate font-mono text-[10px] text-ink-soft">
        {user.username ? `@${user.username}` : "no username yet"}
      </p>
      {(user.instagramHandle || user.creatorEnabled) && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {user.instagramHandle && <span dir="ltr" className="font-mono text-[9px] text-ink-soft">IG @{user.instagramHandle}</span>}
          {user.isVerified && <span className="border border-leaf-deep bg-leaf/10 px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest text-leaf-deep">verified</span>}
          {user.isVerified && user.verifiedAt && <span className="font-mono text-[8px] text-ink-soft">{user.verifiedAt.slice(0, 10)}</span>}
          {!user.isVerified && user.handleCheckResult && (
            <span className={cn("border px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest", user.handleCheckResult === "found" ? "border-leaf-deep text-leaf-deep" : "border-line text-ink-soft")}>
              {user.handleCheckResult}
            </span>
          )}
          {(user.referralCount ?? 0) > 0 && <span className="border border-ink bg-mustard px-1 py-px font-mono text-[8px] font-bold uppercase text-ink-on-accent">referrals {user.referralCount}</span>}
          {user.creatorEnabled && <span className={cn("border px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest", TIER_CHIP[user.activityTier ?? "bronze"] ?? TIER_CHIP.bronze)}>{user.activityTier ?? "bronze"}</span>}
        </div>
      )}
    </div>
  );
}

function UserRoleControl({
  user,
  isSelf,
  selfRoleNote,
  onChange,
  onCreatorChange,
}: {
  user: UserRow;
  isSelf: boolean;
  selfRoleNote: string;
  onChange: (role: string) => void;
  onCreatorChange: (enabled: boolean) => void;
}) {
  const readOnly = isSelf || user.role === "staff";
  return (
    <div className="min-w-0">
      {readOnly ? (
        <span title={isSelf ? selfRoleNote : "Legacy staff role is read-only; assign editor for current panel access."} className={cn("inline-block border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", ROLE_BADGE[user.role] ?? ROLE_BADGE.user)}>
          {user.role}
        </span>
      ) : (
        <Select value={user.role} onValueChange={onChange}>
          <SelectTrigger
            aria-label={`Role for ${user.email}`}
            className={cn("h-8 w-full min-w-0 max-w-[82px] border-2 font-mono text-[8px] font-bold uppercase tracking-widest sm:w-28 sm:max-w-none sm:text-[10px]", ROLE_BADGE[user.role] ?? ROLE_BADGE.user)}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            {(user.role === "admin" ? ROLE_OPTIONS : ROLE_OPTIONS.filter((role) => role !== "admin")).map((role) => (
              <SelectItem key={role} value={role} className="uppercase">{role}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
          <Switch checked={user.creatorEnabled} onCheckedChange={onCreatorChange} aria-label={`Creator profile for ${user.email}`} />
          Creator profile
        </label>
        <PartnerBadge partner={user.partner} />
      </div>
    </div>
  );
}

function UserRowActions({
  user,
  mobile = false,
  isSelf = false,
  resetBusy,
  deleteBusy,
  onReset,
  onDeactivate,
}: {
  user: UserRow;
  mobile?: boolean;
  isSelf?: boolean;
  resetBusy: boolean;
  deleteBusy: boolean;
  onReset: (user: UserRow) => void;
  onDeactivate: (user: UserRow) => void;
}) {
  const buttonClass = mobile
    ? "min-h-10 border-2 border-line bg-surface px-2 font-mono text-[9px] font-bold uppercase"
    : "h-8 w-8 border border-line bg-surface p-0";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {user.role !== "user" && (
        <Button asChild variant="outline" className={buttonClass}>
          <Link href={`/admin/users/${encodeURIComponent(user.id)}/edit`} aria-label={`Edit profile for ${user.email}`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />{mobile && <span>Edit</span>}
          </Link>
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={() => onReset(user)}
        disabled={resetBusy}
        aria-label={`Reset password for ${user.email}`}
        title="Reset password (auto-generated + copied)"
        className={buttonClass}
      >
        {resetBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <KeyRound className="h-3.5 w-3.5" aria-hidden />}
        {mobile && <span>Password</span>}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => onDeactivate(user)}
        disabled={deleteBusy || !user.isActive || isSelf}
        aria-label={`Deactivate ${user.email}`}
        title="Deactivate account"
        className={cn(buttonClass, "border-brand text-brand-deep")}
      >
        <UserX className="h-3.5 w-3.5" aria-hidden />{mobile && <span>Deactivate</span>}
      </Button>
    </div>
  );
}

export function UsersClient({ initialUsers }: { initialUsers: UserRow[] }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [loading, setLoading] = useState(false);

  // role/active confirm state
  const [pending, setPending] = useState<{ user: UserRow; role?: string; creatorEnabled?: boolean; isActive?: boolean } | null>(null);
  const [patchBusy, setPatchBusy] = useState(false);

  // delete (soft) confirm state
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // reset-password dialog + generated password reveal
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);
  const [revealPw, setRevealPw] = useState<{ email: string; password: string | null; verificationUrl?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // create-account dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cUsername, setCUsername] = useState("");
  const [cPassword, setCPassword] = useState("");
  const [cRole, setCRole] = useState<string>("editor");
  const [cCreatorEnabled, setCCreatorEnabled] = useState(false);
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
        .filter((u) => roleFilter === "all" || (roleFilter === "partner" ? !!u.partner : roleFilter === "creator" ? u.creatorEnabled : u.role === roleFilter))
        .filter((u) => tierFilter === "all" || (u.creatorEnabled && (u.activityTier ?? "bronze") === tierFilter)),
    [users, roleFilter, tierFilter],
  );
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));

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
          ...(pending.creatorEnabled !== undefined ? { creatorEnabled: pending.creatorEnabled } : {}),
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
      admin_role_reserved: "Admin access is reserved for your account.",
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

  function onToggleCreator(u: UserRow, next: boolean) {
    if (next === u.creatorEnabled) return;
    setPending({ user: u, creatorEnabled: next });
  }

  async function onCopyPassword() {
    if (!revealPw?.password) return;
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
          username: cUsername.trim(),
          password: cPassword.trim() || undefined,
          role: cRole,
          creatorEnabled: cCreatorEnabled,
        }),
      });
      const data = (await res.json()) as { user?: UserRow; generatedPassword?: string; verificationUrl?: string; error?: string };
      if (res.status === 201 && data.user) {
        setUsers((prev) => [...prev, data.user!]);
        setCreateOpen(false);
        setCName(""); setCEmail(""); setCUsername(""); setCPassword(""); setCRole("editor");
        setCCreatorEnabled(false);
        if (data.generatedPassword || data.verificationUrl) {
          setRevealPw({ email: data.user.email, password: data.generatedPassword ?? null, verificationUrl: data.verificationUrl });
          setCopied(false);
        }
        toast({
          title: "Account created",
          description: data.generatedPassword
            ? "Verification email sent. Copy the generated password below; sign-in remains locked until email verification."
            : `Verification email sent to ${data.user.email}. Sign-in remains locked until verified.`,
        });
      } else {
        const text: Record<string, string> = {
          email_taken: "That email is already registered.",
          username_taken: "That username is already registered.",
          invalid_input: "Check fields — username 3–30 characters (lowercase letters, numbers, underscores).",
          email_unavailable: "Email delivery is unavailable. No account was kept; retry after email is configured.",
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
          className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          <UserPlus className="h-4 w-4" aria-hidden /> Add user
        </Button>
      </div>

      {/* search + role filters */}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => { setPage(1); setQuery(e.target.value); }}
            placeholder="Search name, email, username or partner…"
            aria-label="Search users"
            className="h-10 surface-raised-sm pl-9 font-mono text-sm"
          />
          {loading && (
            <LoaderCircle className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-soft" aria-hidden />
          )}
        </div>
        <Select value={roleFilter} onValueChange={(v) => { setPage(1); setRoleFilter(v as RoleFilter); }}>
          <SelectTrigger aria-label="Filter by role"
            className="h-10 w-full border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            {FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value} className="uppercase">{f.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* I8 — activity-tier filter */}
        <Select value={tierFilter} onValueChange={(v) => { setPage(1); setTierFilter(v as TierFilter); }}>
          <SelectTrigger aria-label="Filter by activity tier"
            className="h-10 w-full border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-widest">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-2 border-ink font-mono text-xs">
            {TIER_FILTERS.map((t) => (
              <SelectItem key={t} value={t} className="uppercase">{t === "all" ? "All tiers" : t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {filtered.length === 0 && (
        <div className="surface-raised p-8 text-center font-mono text-xs text-ink-soft" role="status">
          No accounts match “{query}”.
        </div>
      )}

      <ul className="hidden" aria-label="User accounts">
        {sliceAdminPage(filtered, safePage, pageSize).map((user) => {
          const isSelf = user.id === meId;
          return (
            <li key={user.id} className="surface-raised-sm space-y-3 p-3 sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <UserIdentity user={user} isSelf={isSelf} />
                <div className="flex shrink-0 flex-col items-center gap-1 border-l border-line pl-3">
                  <span className="font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft">Active</span>
                  <Switch
                    checked={user.isActive}
                    onCheckedChange={(value) => onToggleActive(user, value)}
                    disabled={isSelf}
                    aria-label={`Active for ${user.email}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 border-t border-line pt-3">
                <div>
                  <p className="mb-1 font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft">Account role</p>
                  <UserRoleControl
                    user={user}
                    isSelf={isSelf}
                    selfRoleNote={selfRoleNote}
                    onChange={(role) => { if (role !== user.role) setPending({ user, role }); }}
                    onCreatorChange={(creatorEnabled) => onToggleCreator(user, creatorEnabled)}
                  />
                </div>
                <p className="text-right font-mono text-[9px] text-ink-soft">Joined<br />{user.createdAt.slice(0, 10)}</p>
              </div>
              <div className="border-t border-line pt-3">
                <p className="mb-2 font-mono text-[8px] font-bold uppercase tracking-widest text-ink-soft">Account actions</p>
                <UserRowActions
                  user={user}
                  mobile
                  isSelf={isSelf}
                  resetBusy={resetBusyId !== null}
                  deleteBusy={deleteBusy}
                  onReset={(target) => void onResetPassword(target)}
                  onDeactivate={setDeleteTarget}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="min-w-0 surface-raised">
          <table className="w-full table-fixed border-collapse text-sm">
            <caption className="sr-only">User accounts, partner status and access management</caption>
            <colgroup>
              <col className="w-[29%] sm:w-[34%]" />
              <col className="w-[36%] sm:w-[22%]" />
              <col className="w-[16%] sm:w-[8%]" />
              <col className="hidden sm:table-column sm:w-[12%]" />
              <col className="w-[19%] sm:w-[24%]" />
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-1 py-2 font-mono text-[8px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Account</th>
                <th scope="col" className="px-1 py-2 font-mono text-[8px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Role / partner</th>
                <th scope="col" className="px-0 py-2 text-center font-mono text-[7px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]"><span className="sm:hidden">On</span><span className="hidden sm:inline">Active</span></th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Joined</th>
                <th scope="col" className="px-1 py-2 text-right font-mono text-[8px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sliceAdminPage(filtered, safePage, pageSize).map((user) => {
                const isSelf = user.id === meId;
                return (
                  <tr key={user.id} className="border-b border-line last:border-b-0 transition-colors hover:bg-surface-dim/70">
                    <td className="px-1 py-2 align-top sm:px-4 sm:py-3"><UserIdentity user={user} isSelf={isSelf} /></td>
                    <td className="break-words px-1 py-2 align-top sm:px-4 sm:py-3">
                      <UserRoleControl
                        user={user}
                        isSelf={isSelf}
                        selfRoleNote={selfRoleNote}
                        onChange={(role) => { if (role !== user.role) setPending({ user, role }); }}
                        onCreatorChange={(creatorEnabled) => onToggleCreator(user, creatorEnabled)}
                      />
                    </td>
                    <td className="px-0 py-2 text-center align-top sm:px-4 sm:py-3">
                      <Switch
                        checked={user.isActive}
                        onCheckedChange={(value) => onToggleActive(user, value)}
                        disabled={isSelf}
                        aria-label={`Active for ${user.email}`}
                      />
                    </td>
                    <td className="hidden px-4 py-3 align-top font-mono text-[10px] text-ink-soft sm:table-cell">{user.createdAt.slice(0, 10)}</td>
                    <td className="px-1 py-2 align-top sm:px-4 sm:py-3">
                      <UserRowActions
                        user={user}
                        isSelf={isSelf}
                        resetBusy={resetBusyId !== null}
                        deleteBusy={deleteBusy}
                        onReset={(target) => void onResetPassword(target)}
                        onDeactivate={setDeleteTarget}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* role/active CONFIRM MODAL */}
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="max-w-sm surface-raised">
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
              {pending?.creatorEnabled !== undefined && (
                <>
                  creator studio <strong className="text-ink">{pending?.creatorEnabled ? "ON" : "OFF"}</strong> —
                  this is independent of their account role.
                </>
              )}
              . Their active sessions are invalidated; the change applies on their next request.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs font-bold uppercase tracking-wider hover:bg-surface-dim">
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
        <AlertDialogContent className="max-w-sm surface-raised">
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
            <AlertDialogCancel className="surface-raised-sm font-mono text-xs font-bold uppercase tracking-wider hover:bg-surface-dim">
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
        <DialogContent className="max-w-sm surface-raised" dir="ltr">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Account access
            </DialogTitle>
          </DialogHeader>
          <p className="font-mono text-xs leading-relaxed text-ink-soft">
            For <strong className="text-ink">{revealPw?.email}</strong>. Email verification is required before sign-in.
          </p>
          {revealPw?.password ? <div className="flex items-center gap-2">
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
          </div> : null}
          {revealPw?.verificationUrl ? (
            <a href={`${new URL(revealPw.verificationUrl).pathname}${new URL(revealPw.verificationUrl).search}`} className="inline-flex min-h-10 items-center border-2 border-ink bg-brand-deep px-3 font-mono text-xs font-bold uppercase tracking-widest text-ink shadow-hard-sm">
              Verify email
            </a>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* CREATE-ACCOUNT DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm surface-raised" dir="ltr">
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
              <Label htmlFor="uc-username" className="font-mono text-[10px] uppercase tracking-wider">Public username</Label>
              <Input id="uc-username" value={cUsername} onChange={(e) => setCUsername(e.target.value.toLowerCase())} required minLength={3} maxLength={30}
                autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="byte_chef"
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
                  {CREATE_ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r} className="uppercase">{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="font-mono text-[9px] text-ink-soft">Admin access is reserved for your account.</p>
            </div>
            <label className="flex items-center gap-2 border border-line bg-surface-dim p-2 font-mono text-[10px] font-bold uppercase tracking-wider">
              <Switch checked={cCreatorEnabled} onCheckedChange={setCCreatorEnabled} aria-label="Enable creator studio" />
              Enable creator profile and studio
            </label>
            {createError && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-mono text-xs text-brand-deep">
                {createError}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={createBusy}
                className="h-9 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep">
                {createBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
