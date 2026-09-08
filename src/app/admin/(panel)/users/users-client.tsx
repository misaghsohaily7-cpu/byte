"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, LoaderCircle, Pencil, Search, UserPlus } from "lucide-react";
import { useSession } from "next-auth/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

/**
 * UsersClient (R4a) — searchable table + role dropdown (confirm modal) +
 * create-account dialog. Admin-only (the page's server gate already
 * checked; the APIs re-check independently).
 *
 * Long-list discipline: the table area scrolls (max-h + overflow) and the
 * search is server-side (?q=) with a 250ms debounce.
 */

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
  updatedAt: string;
};

const ROLE_BADGE: Record<string, string> = {
  admin: "border-brand bg-brand text-surface",
  editor: "border-ink bg-mustard text-ink",
  staff: "border-ink bg-olive text-surface",
  user: "border-ink bg-surface-dim text-ink-soft",
};

const ROLE_OPTIONS = ["admin", "editor", "user"] as const;

/** Panel-role users (editor/staff/admin) get an author-profile editor. */
const PANEL_ROLES = ["admin", "editor", "staff"] as const;
function isPanelRole(role: string): boolean {
  return (PANEL_ROLES as readonly string[]).includes(role);
}

export function UsersClient({ initialUsers }: { initialUsers: UserRow[] }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  // role-change confirm state
  const [pending, setPending] = useState<{ user: UserRow; role: string } | null>(null);
  const [patchBusy, setPatchBusy] = useState(false);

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

  const selfRoleNote = useMemo(
    () => "Your own role cannot be changed from here (self-lockout guard).",
    [],
  );

  async function confirmRoleChange() {
    if (!pending) return;
    setPatchBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${pending.user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: pending.role }),
      });
      const data = (await res.json()) as { user?: UserRow; error?: string };
      if (res.ok && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === data.user!.id ? data.user! : u)));
        toast({
          title: "Role updated",
          description: `${data.user.email} → ${data.user.role}`,
        });
      } else {
        const text: Record<string, string> = {
          last_admin: "Refused — this is the LAST admin. Create another admin first.",
          self_role_change: "You cannot change your own role.",
          forbidden: "Admin role required.",
        };
        toast({
          title: "Role change failed",
          description: text[data.error ?? ""] ?? `Error ${res.status}`,
          variant: "destructive",
        });
      }
    } finally {
      setPatchBusy(false);
      setPending(null);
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
          password: cPassword,
          role: cRole,
        }),
      });
      const data = (await res.json()) as { user?: UserRow; error?: string };
      if (res.status === 201 && data.user) {
        setUsers((prev) => [...prev, data.user!]);
        setCreateOpen(false);
        setCName("");
        setCEmail("");
        setCPassword("");
        setCRole("editor");
        toast({
          title: "Account created",
          description: `${data.user.email} holds the ${data.user.role} role now.`,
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
            accounts · roles · access
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          className="flex min-h-[40px] items-center gap-2 border-2 border-ink bg-brand font-mono text-[11px] font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          <UserPlus className="h-4 w-4" aria-hidden /> New account
        </Button>
      </div>

      {/* search */}
      <div className="relative">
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

      {/* table */}
      <div className="border-2 border-ink bg-surface shadow-hard">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">User accounts with role management</caption>
            <thead>
              <tr className="border-b-2 border-ink bg-surface-dim text-left">
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Name</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Email</th>
                <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Role</th>
                <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest md:table-cell">Since</th>
                <th scope="col" className="px-4 py-2.5 text-right font-mono text-[10px] font-bold uppercase tracking-widest">Edit</th>
              </tr>
            </thead>
          </table>
        </div>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 font-mono text-xs text-ink-soft">
                    No accounts match “{query}”.
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const isSelf = u.id === meId;
                return (
                  <tr key={u.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                    <td className="px-4 py-2.5">
                      <span className="font-semibold">{u.name ?? "—"}</span>
                      {isSelf && (
                        <span className="ml-2 border border-ink px-1 py-px font-mono text-[8px] font-bold uppercase tracking-widest">
                          you
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{u.email}</td>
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
                    <td className="hidden px-4 py-2.5 font-mono text-[10px] text-ink-soft md:table-cell">
                      {u.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isPanelRole(u.role) ? (
                        <a
                          href={`/admin/users/${encodeURIComponent(u.id)}/edit`}
                          aria-label={`Edit author profile for ${u.email}`}
                          className="inline-flex min-h-[32px] items-center gap-1.5 border-2 border-ink bg-cream px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm transition-colors hover:bg-surface-dim"
                        >
                          <Pencil className="h-3 w-3" aria-hidden /> Edit
                        </a>
                      ) : (
                        <span aria-hidden className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* role-change CONFIRM MODAL */}
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">
              Change role?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              {pending?.user.email} moves{" "}
              <strong className="text-ink">{pending?.user.role}</strong> →{" "}
              <strong className="text-ink">{pending?.role}</strong>. Takes effect
              on their next sign-in (JWT sessions carry the role snapshot).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmRoleChange();
              }}
              disabled={patchBusy}
              className="border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {patchBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
              <Label htmlFor="uc-password" className="font-mono text-[10px] uppercase tracking-wider">Password (min 8)</Label>
              <div className="relative">
                <Input id="uc-password" type={showPw ? "text" : "password"} value={cPassword} onChange={(e) => setCPassword(e.target.value)}
                  required minLength={8} maxLength={72} autoComplete="new-password"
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
