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
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { AdminEmptyState, AdminFilterBar, AdminPageHeader } from "@/components/admin/admin-ui";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type UserRow = {
  id: string;
  accountCode?: string;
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
  partner: { id?: string; businessName: string; status: string } | null;
  membership?: {
    tier: "free" | "club" | "pro";
    code: string | null;
    expiresAt: string | null;
  };
};

type RoleFilter = "all" | "admin" | "editor" | "creator" | "staff" | "user" | "partner";
type TierFilter = "all" | "bronze" | "silver" | "gold" | "platinum";

const TIER_BADGE: Record<string, BadgeProps["variant"]> = {
  bronze: "muted",
  silver: "neutral",
  gold: "mustard",
  platinum: "solidBrand",
};
const TIER_FILTERS: TierFilter[] = ["all", "bronze", "silver", "gold", "platinum"];
const PARTNER_STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  approved: "success",
  pending: "mustard",
  rejected: "brand",
  suspended: "brand",
};

const ROLE_BADGE: Record<string, string> = {
  admin: "border-brand-deep bg-surface text-brand-deep",
  editor: "border-leaf-deep bg-surface text-leaf-deep",
  staff: "border-mustard bg-mustard/20 text-crust",
  user: "border-border bg-surface text-ink-soft",
};

const ROLE_VARIANT: Record<string, BadgeProps["variant"]> = {
  admin: "solidBrand",
  editor: "solidLeaf",
  staff: "mustard",
  user: "muted",
};

const ROLE_OPTIONS = ["admin", "editor", "user"] as const;
const CREATE_ROLE_OPTIONS = ["editor", "user"] as const;
const FILTERS: { value: RoleFilter; fa: string; en: string }[] = [
  { value: "all", fa: "همه", en: "All" },
  { value: "admin", fa: "مدیران", en: "Admins" },
  { value: "editor", fa: "ادیتورها", en: "Editors" },
  { value: "creator", fa: "کریتورها", en: "Creators" },
  { value: "partner", fa: "همکاران", en: "Partners" },
  { value: "staff", fa: "تحریریه", en: "Staff" },
  { value: "user", fa: "کاربران", en: "Users" },
];

const ROLE_LABELS_MAP: Record<string, { fa: string; en: string }> = {
  admin: { fa: "مدیر اصلی", en: "admin" },
  editor: { fa: "ادیتور", en: "editor" },
  staff: { fa: "تحریریه", en: "staff" },
  user: { fa: "کاربر", en: "user" },
};

function PartnerBadge({ partner }: { partner: UserRow["partner"] }) {
  const { text } = useAdminLang();
  if (!partner) return null;
  return (
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
      <Badge variant="muted" size="xs" title={partner.businessName} className="max-w-40 truncate font-body">
        {text("همکار", "Partner")} · {partner.businessName}
      </Badge>
      <Badge variant={PARTNER_STATUS_VARIANT[partner.status] ?? "muted"} size="xs" className="font-mono uppercase">
        {partner.status}
      </Badge>
    </div>
  );
}

function UserIdentity({ user, isSelf = false }: { user: UserRow; isSelf?: boolean }) {
  const { text, num } = useAdminLang();
  const tier = user.membership?.tier ?? "free";
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cn("truncate font-semibold", !user.isActive && "text-ink-soft line-through")}>
          {user.name ?? "—"}
        </span>
        {user.accountCode && (
          <Badge dir="ltr" variant="outline" size="xs" className="font-mono text-[10px] font-bold">
            {user.accountCode}
          </Badge>
        )}
        {tier === "pro" && (
          <Badge dir="ltr" variant="solidBrand" size="xs" className="font-mono text-[10px] font-bold">
            PRO{user.membership?.code ? ` · ${user.membership.code}` : ""}
          </Badge>
        )}
        {tier === "club" && (
          <Badge dir="ltr" variant="mustard" size="xs" className="font-mono text-[10px] font-bold">
            LAB{user.membership?.code ? ` · ${user.membership.code}` : ""}
          </Badge>
        )}
        {isSelf && <Badge variant="outline" size="xs" className="font-body">{text("شما", "you")}</Badge>}
      </div>
      <p dir="ltr" className="truncate font-mono text-[10px] text-ink-soft">{user.email}</p>
      <p dir="ltr" className="truncate font-mono text-[10px] text-ink-soft">
        {user.username ? `@${user.username}` : text("بدون یوزرنیم", "no username yet")}
        {user.membership?.expiresAt ? ` · exp ${user.membership.expiresAt.slice(0, 10)}` : ""}
      </p>
      {(user.instagramHandle || user.creatorEnabled) && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {user.instagramHandle && <span dir="ltr" className="font-mono text-[9px] text-ink-soft">IG @{user.instagramHandle}</span>}
          {user.isVerified && <Badge variant="success" size="xs" className="font-body">{text("تأییدشده", "verified")}</Badge>}
          {user.isVerified && user.verifiedAt && <span dir="ltr" className="font-mono text-[8px] text-ink-soft">{user.verifiedAt.slice(0, 10)}</span>}
          {!user.isVerified && user.handleCheckResult && (
            <Badge variant={user.handleCheckResult === "found" ? "success" : "muted"} size="xs" className="font-mono">
              {user.handleCheckResult}
            </Badge>
          )}
          {(user.referralCount ?? 0) > 0 && <Badge variant="mustard" size="xs" className="font-body">{text("دعوت", "referrals")} {num(user.referralCount ?? 0)}</Badge>}
          {user.creatorEnabled && <Badge variant={TIER_BADGE[user.activityTier ?? "bronze"] ?? "muted"} size="xs" className="font-mono">{user.activityTier ?? "bronze"}</Badge>}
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
  const { text } = useAdminLang();
  const isPartnerAccount = Boolean(user.partner);
  const readOnly = isSelf || user.role === "staff" || isPartnerAccount;
  return (
    <div className="min-w-0">
      {readOnly ? (
        <Badge
          variant={isPartnerAccount ? "mustard" : (ROLE_VARIANT[user.role] ?? "muted")}
          size="xs"
          title={
            isSelf
              ? selfRoleNote
              : isPartnerAccount
                ? text("حساب همکار تجاری از پنل ادیتور جداست.", "Partner accounts are strictly isolated from Editor roles.")
                : "Legacy staff role is read-only; assign editor for current panel access."
          }
          className="font-body font-bold"
        >
          {isPartnerAccount
            ? text("همکار تجاری (پنل مجزا)", "Partner (isolated)")
            : ROLE_LABELS_MAP[user.role]
              ? text(ROLE_LABELS_MAP[user.role].fa, ROLE_LABELS_MAP[user.role].en)
              : user.role}
        </Badge>
      ) : (
        <Select value={user.role} onValueChange={onChange}>
          <SelectTrigger
            aria-label={`Role for ${user.email}`}
            className={cn("h-8 w-full min-w-0 font-body text-xs font-bold sm:w-32", ROLE_BADGE[user.role] ?? ROLE_BADGE.user)}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs">
            {(user.role === "admin" ? ROLE_OPTIONS : ROLE_OPTIONS.filter((role) => role !== "admin")).map((role) => (
              <SelectItem key={role} value={role}>
                {ROLE_LABELS_MAP[role] ? text(ROLE_LABELS_MAP[role].fa, ROLE_LABELS_MAP[role].en) : role}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label
          className={cn(
            "inline-flex items-center gap-2 whitespace-nowrap font-body text-[11px] font-bold text-ink-soft",
            isPartnerAccount ? "cursor-not-allowed opacity-55" : "cursor-pointer",
          )}
        >
          <Switch
            size="sm"
            checked={user.creatorEnabled}
            disabled={isPartnerAccount}
            onCheckedChange={onCreatorChange}
            aria-label={`Creator profile for ${user.email}`}
          />
          <span>{text("دسترسی کریتور", "Creator profile")}</span>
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
  const { text } = useAdminLang();
  const size = mobile ? "xs" : "icon-sm";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {user.role !== "user" && (
        <Button asChild variant="outline" size={size}>
          <Link href={`/admin/users/${encodeURIComponent(user.id)}/edit`} aria-label={`Edit profile for ${user.email}`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />{mobile && <span>{text("ویرایش", "Edit")}</span>}
          </Link>
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => onReset(user)}
        disabled={resetBusy}
        aria-label={`Reset password for ${user.email}`}
        title={text("بازنشانی رمز عبور", "Reset password (auto-generated + copied)")}
      >
        {resetBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <KeyRound className="h-3.5 w-3.5" aria-hidden />}
        {mobile && <span>{text("رمز عبور", "Password")}</span>}
      </Button>
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => onDeactivate(user)}
        disabled={deleteBusy || !user.isActive || isSelf}
        aria-label={`Deactivate ${user.email}`}
        title={text("غیرفعال‌سازی حساب", "Deactivate account")}
        className="border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"
      >
        <UserX className="h-3.5 w-3.5" aria-hidden />{mobile && <span>{text("غیرفعال", "Deactivate")}</span>}
      </Button>
    </div>
  );
}

export function UsersClient({ initialUsers }: { initialUsers: UserRow[] }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const { dir, isFa, text: tLang } = useAdminLang();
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
  const [revealPw, setRevealPw] = useState<{
    email: string;
    username?: string | null;
    password: string | null;
    loginPath?: string;
  } | null>(null);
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

  const searchAbortRef = useRef<AbortController | null>(null);
  const didMount = useRef(false);

  const refresh = useCallback(async (q: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (res.status === 403 || res.status === 401) {
        toast({ title: "Access lost", description: "Admin role required — re-sign in.", variant: "destructive" });
        return;
      }
      const data = (await res.json()) as { users?: UserRow[] };
      if (!controller.signal.aborted) setUsers(data.users ?? []);
    } catch {
      if (controller.signal.aborted) return;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [toast]);

  // debounced server-side search (skip redundant initial mount fetch — initialUsers is SSR-hydrated)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      void refresh(query);
    }, 250);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      searchAbortRef.current?.abort();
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
      last_admin: tLang("آخرین مدیر فعال را نمی‌توان تغییر داد یا غیرفعال کرد.", "Refused — the LAST ACTIVE admin cannot be demoted/deactivated."),
      admin_role_reserved: tLang("نقش مدیر فقط مختص حساب مالک سایت است.", "Admin access is reserved for your account."),
      partner_role_conflict: tLang(
        "حساب همکار تجاری نمی‌تواند هم‌زمان ادیتور یا کریتور شود تا پنل‌ها قاطی نشوند.",
        "Partner accounts cannot simultaneously become Editors or Creators.",
      ),
      self_role_change: tLang("نقش خودتان را نمی‌توانید از اینجا تغییر دهید.", "You cannot change your own role."),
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
    if (!revealPw) return;
    const summary = [
      `Login: ${revealPw.loginPath ?? "/login"}`,
      revealPw.username ? `Username: ${revealPw.username}` : null,
      `Email: ${revealPw.email}`,
      revealPw.password ? `Password: ${revealPw.password}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: tLang("کپی شد", "Copied"),
        description: tLang("اطلاعات ورود در کلیپ‌بورد کپی شد.", "Login credentials copied to clipboard."),
      });
    } catch {
      toast({
        title: tLang("کپی ناموفق بود", "Copy failed"),
        description: tLang("متن را دستی انتخاب و کپی کنید.", "Select and copy manually."),
        variant: "destructive",
      });
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    try {
      const submittedPassword = cPassword.trim();
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName.trim(),
          email: cEmail.trim(),
          username: cUsername.trim(),
          password: submittedPassword || undefined,
          role: cRole,
          creatorEnabled: cCreatorEnabled,
        }),
      });
      const data = (await res.json()) as {
        user?: UserRow;
        generatedPassword?: string;
        loginPath?: string;
        error?: string;
      };
      if (res.status === 201 && data.user) {
        setUsers((prev) => [...prev, data.user!]);
        setCreateOpen(false);
        setCName(""); setCEmail(""); setCUsername(""); setCPassword(""); setCRole("editor");
        setCCreatorEnabled(false);
        setRevealPw({
          email: data.user.email,
          username: data.user.username,
          password: data.generatedPassword ?? (submittedPassword || null),
          loginPath: data.loginPath ?? "/login",
        });
        setCopied(false);
        toast({
          title: tLang("حساب ساخته و فعال شد", "Account created & ready"),
          description: tLang(
            "حساب بلافاصله قابل ورود است؛ مشخصات ورود را برای فرد ارسال کنید.",
            "Account is active immediately; share the login credentials below.",
          ),
        });
      } else {
        const errText: Record<string, string> = {
          email_taken: tLang("این ایمیل قبلاً ثبت شده است.", "That email is already registered."),
          username_taken: tLang("این نام کاربری قبلاً انتخاب شده است.", "That username is already registered."),
          invalid_input: tLang(
            "فیلدها را بررسی کنید — نام کاربری باید ۳ تا ۳۰ حرف انگلیسی کوچک/عدد/زیرخط و رمز حداقل ۸ کاراکتر باشد.",
            "Check fields — username 3–30 chars (lowercase letters, numbers, underscores) and password >= 8 chars.",
          ),
        };
        setCreateError(errText[data.error ?? ""] ?? tLang(`خطا (${res.status})`, `Error ${res.status}`));
      }
    } finally {
      setCreateBusy(false);
    }
  }

  return (
    <div className="space-y-4" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminPageHeader
        title={tLang("کاربران و نقش‌ها", "Users")}
        subtitle={tLang("ساخت ادیتور و کاربر · نقش‌ها · وضعیت فعال", "Provision editors & users · roles · active state")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
              <Link href="/admin/partners">{tLang("ساخت همکار تجاری (پارتنر)", "New Partner Account")}</Link>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-2 font-body text-xs font-bold">
              <UserPlus className="h-4 w-4" aria-hidden /> {tLang("افزودن ادیتور / کاربر", "Add Editor / User")}
            </Button>
          </div>
        }
      />

      {/* search + role filters */}
      <AdminFilterBar className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => { setPage(1); setQuery(e.target.value); }}
            placeholder={tLang("جستجوی نام، ایمیل، یوزرنیم یا همکار…", "Search name, email, username or partner…")}
            aria-label={tLang("جستجوی کاربران", "Search users")}
            className="h-10 ps-9 font-body text-sm"
          />
          {loading && (
            <LoaderCircle className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-soft" aria-hidden />
          )}
        </div>
        <Select value={roleFilter} onValueChange={(v) => { setPage(1); setRoleFilter(v as RoleFilter); }}>
          <SelectTrigger aria-label={tLang("فیلتر نقش", "Filter by role")} className="h-10 w-full font-body text-xs font-bold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs">
            {FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>{tLang(f.fa, f.en)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* I8 — activity-tier filter */}
        <Select value={tierFilter} onValueChange={(v) => { setPage(1); setTierFilter(v as TierFilter); }}>
          <SelectTrigger aria-label={tLang("فیلتر سطح فعالیت", "Filter by activity tier")} className="h-10 w-full font-body text-xs font-bold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs">
            {TIER_FILTERS.map((t) => (
              <SelectItem key={t} value={t}>{t === "all" ? tLang("همه سطوح", "All tiers") : t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </AdminFilterBar>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {filtered.length === 0 ? (
        <AdminEmptyState message={tLang(`حسابی با فیلتر «${query}» یافت نشد.`, `No accounts match “${query}”.`)} />
      ) : (
        <>
          <ul className="space-y-3 md:hidden" aria-label={tLang("حساب‌های کاربران", "User accounts")}>
            {sliceAdminPage(filtered, safePage, pageSize).map((user) => {
              const isSelf = user.id === meId;
              return (
                <li key={user.id}>
                  <Surface variant="raised" className="space-y-3 p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-3">
                      <UserIdentity user={user} isSelf={isSelf} />
                      <label className="flex shrink-0 cursor-pointer flex-col items-center gap-1.5 border-s border-line ps-3 has-[:disabled]:cursor-not-allowed">
                        <span className="font-body text-[10px] font-bold text-ink-soft">{tLang("فعال", "Active")}</span>
                        <Switch
                          size="sm"
                          checked={user.isActive}
                          onCheckedChange={(value) => onToggleActive(user, value)}
                          disabled={isSelf}
                          aria-label={`Active for ${user.email}`}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 border-t border-line pt-3">
                      <div>
                        <p className="mb-1 font-body text-[10px] font-bold text-ink-soft">{tLang("نقش حساب", "Account role")}</p>
                        <UserRoleControl
                          user={user}
                          isSelf={isSelf}
                          selfRoleNote={selfRoleNote}
                          onChange={(role) => { if (role !== user.role) setPending({ user, role }); }}
                          onCreatorChange={(creatorEnabled) => onToggleCreator(user, creatorEnabled)}
                        />
                      </div>
                      <p dir="ltr" className="text-right font-mono text-[9px] text-ink-soft">{tLang("عضویت", "Joined")}<br />{user.createdAt.slice(0, 10)}</p>
                    </div>
                    <div className="border-t border-line pt-3">
                      <p className="mb-2 font-body text-[10px] font-bold text-ink-soft">{tLang("عملیات حساب", "Account actions")}</p>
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
                  </Surface>
                </li>
              );
            })}
          </ul>

          <Table variant="admin" containerClassName="hidden md:block" className="table-fixed">
            <caption className="sr-only">{tLang("مدیریت حساب‌های کاربری", "User accounts, partner status and access management")}</caption>
            <colgroup>
              <col className="w-[34%]" />
              <col className="w-[22%]" />
              <col className="w-[8%]" />
              <col className="w-[12%]" />
              <col className="w-[24%]" />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead>{tLang("حساب", "Account")}</TableHead>
                <TableHead>{tLang("نقش / همکار", "Role / partner")}</TableHead>
                <TableHead className="text-center">{tLang("فعال", "Active")}</TableHead>
                <TableHead>{tLang("تاریخ عضویت", "Joined")}</TableHead>
                <TableHead className="text-end">{tLang("عملیات", "Actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sliceAdminPage(filtered, safePage, pageSize).map((user) => {
                const isSelf = user.id === meId;
                return (
                  <TableRow key={user.id}>
                    <TableCell className="align-top"><UserIdentity user={user} isSelf={isSelf} /></TableCell>
                    <TableCell className="break-words align-top">
                      <UserRoleControl
                        user={user}
                        isSelf={isSelf}
                        selfRoleNote={selfRoleNote}
                        onChange={(role) => { if (role !== user.role) setPending({ user, role }); }}
                        onCreatorChange={(creatorEnabled) => onToggleCreator(user, creatorEnabled)}
                      />
                    </TableCell>
                    <TableCell className="text-center align-top">
                      <div className="flex justify-center pt-1">
                        <Switch
                          size="sm"
                          checked={user.isActive}
                          onCheckedChange={(value) => onToggleActive(user, value)}
                          disabled={isSelf}
                          aria-label={`Active for ${user.email}`}
                        />
                      </div>
                    </TableCell>
                    <TableCell dir="ltr" className="align-top font-mono text-[10px] text-ink-soft">{user.createdAt.slice(0, 10)}</TableCell>
                    <TableCell className="text-end align-top">
                      <div className="inline-flex justify-end">
                        <UserRowActions
                          user={user}
                          isSelf={isSelf}
                          resetBusy={resetBusyId !== null}
                          deleteBusy={deleteBusy}
                          onReset={(target) => void onResetPassword(target)}
                          onDeactivate={setDeleteTarget}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}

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
              className="border-2 border-border bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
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
              className="border-2 border-border bg-brand font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {deleteBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* GENERATED-PASSWORD / READY CREDENTIALS REVEAL */}
      <Dialog open={!!revealPw} onOpenChange={(o) => !o && setRevealPw(null)}>
        <DialogContent className="max-w-sm surface-raised" dir={dir}>
          <DialogHeader>
            <DialogTitle className="font-display text-base font-bold">
              {tLang("اطلاعات ورود حساب کاربری", "Account credentials")}
            </DialogTitle>
          </DialogHeader>
          <p className="font-body text-xs leading-6 text-ink-soft">
            {tLang(
              "این حساب فعال است و بلافاصله می‌تواند از مسیر زیر وارد شود:",
              "This account is active and can sign in immediately:",
            )}
          </p>
          <div className="space-y-2 rounded-base border-2 border-border bg-cream p-3 font-mono text-xs" dir="ltr">
            <p><span className="text-ink-soft">Login: </span><strong>{revealPw?.loginPath ?? "/login"}</strong></p>
            {revealPw?.username && <p><span className="text-ink-soft">Username: </span><strong>{revealPw.username}</strong></p>}
            <p><span className="text-ink-soft">Email: </span><strong>{revealPw?.email}</strong></p>
            {revealPw?.password && <p><span className="text-ink-soft">Password: </span><strong>{revealPw.password}</strong></p>}
          </div>
          <Button
            type="button"
            onClick={onCopyPassword}
            aria-label={tLang("کپی اطلاعات ورود", "Copy credentials")}
            className="min-h-[36px] w-full border-2 border-border bg-mustard font-body text-xs font-bold text-ink-on-accent shadow-hard-sm hover:bg-amber"
          >
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
            {copied ? tLang("کپی شد", "Copied") : tLang("کپی مشخصات ورود", "Copy login details")}
          </Button>
        </DialogContent>
      </Dialog>

      {/* CREATE-ACCOUNT DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm surface-raised" dir={dir}>
          <DialogHeader>
            <DialogTitle className="font-display text-base font-bold">
              {tLang("ساخت حساب ادیتور یا کاربر", "Create Editor / User account")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3" aria-label="Create account">
            <div className="space-y-1">
              <Label htmlFor="uc-name" className="font-body text-xs font-bold">{tLang("نام نمایشی", "Display name")}</Label>
              <Input id="uc-name" value={cName} onChange={(e) => setCName(e.target.value)} required minLength={2} maxLength={40}
                className="h-9 border-2 border-border bg-cream font-body text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-email" className="font-body text-xs font-bold">{tLang("ایمیل", "Email")}</Label>
              <Input id="uc-email" dir="ltr" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} required
                className="h-9 border-2 border-border bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-username" className="font-body text-xs font-bold">{tLang("نام کاربری (برای ورود)", "Username")}</Label>
              <Input id="uc-username" value={cUsername} onChange={(e) => setCUsername(e.target.value.toLowerCase())} required minLength={3} maxLength={30}
                autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="byte_editor"
                className="h-9 border-2 border-border bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-password" className="font-body text-xs font-bold">
                {tLang("رمز عبور (اختیاری — در صورت خالی بودن خودکار ساخته می‌شود)", "Password (optional — auto-generated if empty)")}
              </Label>
              <div className="relative">
                <Input id="uc-password" dir="ltr" type={showPw ? "text" : "password"} value={cPassword} onChange={(e) => setCPassword(e.target.value)}
                  minLength={8} maxLength={72} autoComplete="new-password"
                  className="h-9 bg-cream pe-9 font-mono text-sm" />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="uc-role" className="font-body text-xs font-bold">{tLang("نقش", "Role")}</Label>
              <Select value={cRole} onValueChange={setCRole}>
                <SelectTrigger id="uc-role" aria-label="Account role"
                  className="h-9 w-full border-2 border-border bg-cream font-body text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-2 border-border font-body text-xs">
                  {CREATE_ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r === "editor" ? tLang("ادیتور / نویسنده (Editor)", "Editor") : tLang("کاربر عادی (User)", "User")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="font-body text-[11px] text-ink-soft">
                {tLang("دسترسی مدیر اصلی فقط مختص حساب شماست.", "Admin access is reserved for your account.")}
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 border border-line bg-surface-dim px-3 py-2.5 font-body text-xs font-semibold">
              <Switch checked={cCreatorEnabled} onCheckedChange={setCCreatorEnabled} aria-label="Enable creator studio" />
              <span>{tLang("فعال‌سازی پنل و پروفایل کریتور", "Enable creator profile and studio")}</span>
            </label>
            {createError && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-body text-xs text-brand-deep">
                {createError}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={createBusy}
                className="h-9 w-full border-2 border-border bg-brand-deep font-body text-xs font-bold text-surface shadow-hard-sm hover:bg-brand-deep">
                {createBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : tLang("ساخت حساب و دریافت مشخصات ورود", "Create account")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
