"use client";

/**
 * PHASE 3A — admin partner moderation table: filters (all/pending/approved/
 * suspended), row actions approve/reject/suspend, inline commission edit
 * (0–50) and the isTrusted switch. All writes go through
 * PUT /api/admin/partners/[id] (requireAdmin boundary).
 */

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Check, Copy, Eye, EyeOff, Handshake, LoaderCircle, ReceiptText, UserPlus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type {
  PartnerSettlementOverview,
  PartnerSettlementSummary,
} from "@/lib/repositories/partner-settlements";

function formatTomanBigInt(raw: string): string {
  try {
    return BigInt(raw).toLocaleString("en-US");
  } catch {
    return raw;
  }
}

type PartnerRow = {
  id: string;
  partnerCode?: string;
  businessName: string;
  slug: string;
  status: string;
  commissionRate: number;
  isTrusted: boolean;
  createdAt: string;
  ownerEmail: string;
  ownerName: string | null;
  verticals: { id: string; nameEn: string; nameFa: string }[];
  productCount: number;
  recipeCount: number;
  settlement?: {
    paidOrdersCount: number;
    grossSalesToman: string;
    commissionToman: string;
    payoutToman: string;
  };
};

const FILTERS = ["all", "pending", "approved", "suspended"] as const;

const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  approved: "success",
  pending: "brand",
  rejected: "mustard",
  suspended: "muted",
};

const STATUS_LABELS: Record<string, { fa: string; en: string }> = {
  all: { fa: "همه", en: "all" },
  pending: { fa: "در انتظار", en: "pending" },
  approved: { fa: "تأییدشده", en: "approved" },
  rejected: { fa: "ردشده", en: "rejected" },
  suspended: { fa: "معلق", en: "suspended" },
};

function StatusBadge({ status }: { status: string }) {
  const { text } = useAdminLang();
  const label = STATUS_LABELS[status] ? text(STATUS_LABELS[status].fa, STATUS_LABELS[status].en) : status;
  return (
    <Badge
      variant={STATUS_VARIANT[status] ?? "neutral"}
      size="xs"
      aria-label={label}
      title={label}
      className="font-body font-bold"
    >
      {label}
    </Badge>
  );
}

export function PartnersClient({
  initial,
  verticals = [],
  initialSettlementOverview,
}: {
  initial: PartnerRow[];
  verticals?: { id: string; nameFa: string; nameEn: string }[];
  initialSettlementOverview?: PartnerSettlementOverview;
}) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [rows, setRows] = useState<PartnerRow[]>(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [commission, setCommission] = useState<Record<string, string>>({});
  const refetchAbortRef = useRef<AbortController | null>(null);

  // Admin create-partner modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pUsername, setPUsername] = useState("");
  const [pPassword, setPPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pBusiness, setPBusiness] = useState("");
  const [pSlug, setPSlug] = useState("");
  const [pCommission, setPCommission] = useState("15");
  const [pBioFa, setPBioFa] = useState("");
  const [pWebsite, setPWebsite] = useState("");
  const [pInstagram, setPInstagram] = useState("");
  const [pVerticals, setPVerticals] = useState<string[]>([]);
  const [createdCreds, setCreatedCreds] = useState<{
    loginUrl: string;
    username: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Partner settlement ledger state
  const [settlementOverview, setSettlementOverview] = useState<PartnerSettlementOverview>(
    initialSettlementOverview ?? { partners: [], history: [] },
  );
  const [settlingPartner, setSettlingPartner] = useState<PartnerSettlementSummary | null>(null);
  const [settleRefCode, setSettleRefCode] = useState("");
  const [settleNote, setSettleNote] = useState("");
  const [settleBusy, setSettleBusy] = useState(false);
  const [settleError, setSettleError] = useState<string | null>(null);

  const partnerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of settlementOverview.partners) map.set(p.partnerId, p.businessName);
    for (const p of rows) map.set(p.id, p.businessName);
    return map;
  }, [settlementOverview.partners, rows]);

  const activeSettlementPartners = useMemo(
    () =>
      settlementOverview.partners.filter(
        (p) => p.unsettledCount > 0 || p.settledCount > 0 || p.history.length > 0,
      ),
    [settlementOverview.partners],
  );

  async function refreshSettlementOverview() {
    try {
      const res = await fetch("/api/admin/partners/settlements", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as PartnerSettlementOverview;
        setSettlementOverview(data);
      }
    } catch {
      /* ignore transient fetch error */
    }
  }

  async function onRecordSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!settlingPartner || settlingPartner.unsettledFulfillmentIds.length === 0) return;
    setSettleError(null);
    setSettleBusy(true);
    try {
      const res = await fetch("/api/admin/partners/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: settlingPartner.partnerId,
          fulfillmentIds: settlingPartner.unsettledFulfillmentIds,
          referenceCode: settleRefCode.trim(),
          note: settleNote.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msgMap: Record<string, string> = {
          already_settled: text("بخشی از این سفارش‌ها قبلاً تسویه شده‌اند.", "One or more fulfillments are already settled."),
          invalid_fulfillments: text("سفارش‌های انتخاب‌شده برای تسویه معتبر نیستند.", "Selected fulfillments are not eligible for settlement."),
          partner_not_found: text("پارتنر یافت نشد.", "Partner not found."),
          invalid_input: text("کد پیگیری بانکی (حداقل ۲ نویسه) الزامی است.", "Bank transfer reference code (min 2 chars) is required."),
        };
        setSettleError(msgMap[data.error ?? ""] ?? text("ثبت تسویه ناموفق بود.", "Could not record settlement."));
        return;
      }
      await refreshSettlementOverview();
      setSettlingPartner(null);
      setSettleRefCode("");
      setSettleNote("");
      toast({
        title: text("تسویه حساب ثبت شد ✓", "Settlement recorded ✓"),
        description: `${settlingPartner.businessName} · ${settleRefCode.trim()}`,
      });
    } finally {
      setSettleBusy(false);
    }
  }

  const filtered = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = useMemo(() => sliceAdminPage(filtered, safePage, pageSize), [filtered, safePage, pageSize]);
  const pendingCount = useMemo(() => rows.filter((r) => r.status === "pending").length, [rows]);

  async function patch(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...body } as PartnerRow : r)));
        window.dispatchEvent(new Event("byte:approvals-updated"));
        return true;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      toast({ title: "Update failed", description: data.error ?? "", variant: "destructive" });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function refetch(next: (typeof FILTERS)[number]) {
    setPage(1);
    setFilter(next);
    refetchAbortRef.current?.abort();
    const controller = new AbortController();
    refetchAbortRef.current = controller;
    try {
      const res = await fetch(`/api/admin/partners?status=${next}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as { partners?: PartnerRow[] };
        if (!controller.signal.aborted) setRows(data.partners ?? []);
      }
    } catch {
      /* aborted or transient network error */
    }
  }

  function saveCommission(p: PartnerRow) {
    const rate = Number(commission[p.id] ?? p.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
      toast({ title: text("کمیسیون باید بین ۰ تا ۵۰ باشد", "Commission must be 0–50"), variant: "destructive" });
      return;
    }
    void patch(p.id, { commissionRate: rate });
  }

  function toggleCreateVertical(id: string) {
    setPVerticals((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));
  }

  async function onCreatePartner(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreateBusy(true);
    try {
      const res = await fetch("/api/admin/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pName.trim(),
          email: pEmail.trim(),
          username: pUsername.trim().toLowerCase(),
          password: pPassword.trim() || undefined,
          businessName: pBusiness.trim(),
          slug: pSlug.trim() || undefined,
          commissionRate: Number(pCommission) || 15,
          bioFa: pBioFa.trim() || null,
          website: pWebsite.trim() || null,
          instagram: pInstagram.trim() || null,
          verticalIds: pVerticals,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        partner?: PartnerRow;
        credentials?: { loginUrl: string; username: string; email: string; password: string };
        error?: string;
      } | null;

      if (res.status === 201 && data?.partner && data.credentials) {
        setRows((prev) => [data.partner!, ...prev]);
        setCreateOpen(false);
        setPName(""); setPEmail(""); setPUsername(""); setPPassword("");
        setPBusiness(""); setPSlug(""); setPCommission("15");
        setPBioFa(""); setPWebsite(""); setPInstagram(""); setPVerticals([]);
        setCreatedCreds(data.credentials);
        setCopiedCreds(false);
        window.dispatchEvent(new Event("byte:approvals-updated"));
        toast({
          title: text("همکار تجاری ساخته و تایید شد", "Partner account created"),
          description: text("مشخصات ورود آماده ارسال به پارتنر است.", "Login credentials are ready to share."),
        });
      } else {
        const errMap: Record<string, string> = {
          email_taken: text("این ایمیل قبلاً ثبت شده است.", "Email is already registered."),
          username_taken: text("این نام کاربری قبلاً انتخاب شده است.", "Username is already taken."),
          slug_taken: text("این اسلاگ برند قبلاً ثبت شده است.", "Partner slug already exists."),
          invalid_input: text(
            "مقادیر ورودی را بررسی کنید (نام کاربری ۳ تا ۳۰ نویسه انگلیسی کوچک، رمز حداقل ۸ کاراکتر).",
            "Check inputs (username 3–30 lowercase chars, password >= 8 chars).",
          ),
        };
        setCreateError(errMap[data?.error ?? ""] ?? text(`خطا (${res.status})`, `Error ${res.status}`));
      }
    } finally {
      setCreateBusy(false);
    }
  }

  async function onCopyCredentials() {
    if (!createdCreds) return;
    const summary = [
      `Partner Login: ${createdCreds.loginUrl}`,
      `Username: ${createdCreds.username}`,
      `Email: ${createdCreds.email}`,
      `Password: ${createdCreds.password}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2000);
      toast({ title: text("کپی شد", "Copied") });
    } catch {
      toast({ title: text("کپی ناموفق بود", "Copy failed"), variant: "destructive" });
    }
  }

  return (
    <div className="space-y-3" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={filter} onValueChange={(value) => void refetch(value as (typeof FILTERS)[number])}>
          <TabsList>
            {FILTERS.map((f) => (
              <TabsTrigger key={f} value={f} className="gap-1.5 font-body text-xs font-bold">
                {text(STATUS_LABELS[f].fa, STATUS_LABELS[f].en)}
                {f === "pending" && pendingCount > 0 && (
                  <Badge variant={filter === f ? "default" : "brand"} size="xs">
                    {num(pendingCount)}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button type="button" size="sm" variant="mustard" onClick={() => setCreateOpen(true)} className="gap-2 font-body text-xs font-bold">
          <UserPlus className="size-4" aria-hidden />
          {text("ساخت همکار جدید", "Add Partner")}
        </Button>
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-3 md:hidden" aria-label={text("حساب‌های همکار", "Partner accounts")}>
        {visible.length === 0 && (
          <li>
            <AdminEmptyState message={text("همکاری در این فیلتر یافت نشد.", "no partners in this filter")} />
          </li>
        )}
        {visible.map((p) => (
          <li key={p.id}>
            <Surface variant="raised" className="min-w-0 space-y-3 p-3">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="break-words font-semibold" dir="rtl">{p.businessName}</p>
                    {p.partnerCode && (
                      <Badge dir="ltr" variant="outline" size="xs" className="font-mono text-[10px]">
                        {p.partnerCode}
                      </Badge>
                    )}
                  </div>
                  <Link href={`/partners/${p.slug}`} dir="ltr" className="break-all font-mono text-[10px] text-ink-soft hover:text-brand">
                    /partners/{p.slug}
                  </Link>
                  <p className="mt-1 break-all text-xs text-ink-soft">
                    {p.ownerName ?? p.ownerEmail}
                    <span dir="ltr" className="block font-mono text-[11px]">{p.ownerName ? p.ownerEmail : ""}</span>
                  </p>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <div className="flex flex-wrap gap-1">
                {p.verticals.map((v) => (
                  <Badge key={v.id} variant="muted" size="xs" className="font-body">{isFa ? v.nameFa : v.nameEn}</Badge>
                ))}
                <span className="w-full font-body text-[11px] text-ink-soft">
                  {num(p.productCount)} {text("محصول", "products")} · {num(p.recipeCount)} {text("دستور", "recipes")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 border-y border-line py-3">
                <div>
                  <p className="mb-1 font-body text-[11px] font-bold text-ink-soft">{text("کمیسیون", "Commission")}</p>
                  <div className="flex items-center gap-1">
                    <Input
                      inputMode="decimal"
                      aria-label={`commission rate for ${p.slug}`}
                      value={commission[p.id] ?? String(p.commissionRate)}
                      onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))}
                      className="h-8 min-w-0 bg-cream px-2 text-right font-mono text-xs"
                    />
                    <span className="text-[9px] text-ink-soft">%</span>
                    <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => saveCommission(p)} className="font-body text-xs font-bold">
                      {text("ثبت", "set")}
                    </Button>
                  </div>
                </div>
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="font-body text-[11px] font-bold text-ink-soft">{text("معتبر", "Trusted")}</span>
                  <Switch
                    size="sm"
                    checked={p.isTrusted}
                    disabled={busyId === p.id}
                    aria-label={`toggle trusted for ${p.slug}`}
                    onCheckedChange={(next) => void patch(p.id, { isTrusted: next })}
                  />
                </label>
                <div>
                  <p className="font-body text-[11px] font-bold text-ink-soft">{text("تاریخ ثبت", "Created")}</p>
                  <p dir="ltr" className="font-mono text-xs">{p.createdAt.slice(0, 10)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.status === "pending" && (
                  <>
                    <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="flex-1 font-body font-bold">
                      {text("تأیید", "approve")}
                    </Button>
                    <Button type="button" variant="destructive" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "rejected" })} className="flex-1 font-body font-bold">
                      {text("رد", "reject")}
                    </Button>
                  </>
                )}
                {p.status === "approved" && (
                  <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "suspended" })} className="flex-1 font-body font-bold">
                    {text("تعلیق", "suspend")}
                  </Button>
                )}
                {p.status === "suspended" && (
                  <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="flex-1 font-body font-bold">
                    {text("بازگردانی", "restore")}
                  </Button>
                )}
                {busyId === p.id && <LoaderCircle className="h-4 w-4 animate-spin self-center text-ink-soft" aria-label="Saving partner" />}
              </div>
            </Surface>
          </li>
        ))}
      </ul>

      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed font-body text-xs">
        <colgroup><col className="w-[15%]" /><col className="w-[13%]" /><col className="w-[14%]" /><col className="w-[9%]" /><col className="w-[13%]" /><col className="w-[7%]" /><col className="w-[11%]" /><col className="w-[8%]" /><col className="w-[10%]" /></colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>{text("کسب‌وکار", "Business")}</TableHead>
            <TableHead>{text("مالک", "Owner")}</TableHead>
            <TableHead>{text("دنیاها", "Worlds")}</TableHead>
            <TableHead>{text("وضعیت", "Status")}</TableHead>
            <TableHead>{text("کمیسیون", "Rate")}</TableHead>
            <TableHead className="text-center">{text("معتبر", "Trusted")}</TableHead>
            <TableHead>{text("فروش / تسویه", "Sales / Payout")}</TableHead>
            <TableHead>{text("تاریخ", "Created")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && (
            <TableRow>
              <TableCell colSpan={9} className="px-3 py-8 text-center text-ink-soft">
                {text("همکاری در این فیلتر یافت نشد.", "no partners in this filter")}
              </TableCell>
            </TableRow>
          )}
          {visible.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="break-words">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold" dir="rtl">{p.businessName}</p>
                  {p.partnerCode && (
                    <Badge dir="ltr" variant="outline" size="xs" className="font-mono text-[10px]">
                      {p.partnerCode}
                    </Badge>
                  )}
                </div>
                <Link href={`/partners/${p.slug}`} dir="ltr" className="font-mono text-[10px] text-ink-soft hover:text-brand">
                  /partners/{p.slug}
                </Link>
              </TableCell>
              <TableCell dir="ltr" className="break-all font-mono text-ink-soft">{p.ownerEmail}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {p.verticals.map((v) => (
                    <Badge key={v.id} variant="muted" size="xs" className="font-body">{isFa ? v.nameFa : v.nameEn}</Badge>
                  ))}
                </div>
                <span className="mt-1 block text-[10px] text-ink-soft">
                  {num(p.productCount)} {text("محصول", "p")} · {num(p.recipeCount)} {text("دستور", "r")}
                </span>
              </TableCell>
              <TableCell><StatusBadge status={p.status} /></TableCell>
              <TableCell>
                <div className="flex items-center gap-1">
                  <Input
                    inputMode="decimal"
                    aria-label={`commission rate for ${p.slug}`}
                    value={commission[p.id] ?? String(p.commissionRate)}
                    onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))}
                    className="h-8 w-12 min-w-0 bg-cream px-1.5 text-right font-mono text-xs"
                  />
                  <span className="text-[9px] text-ink-soft">%</span>
                  <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => saveCommission(p)} className="font-body text-xs font-bold">
                    {text("ثبت", "set")}
                  </Button>
                </div>
              </TableCell>
              <TableCell className="text-center">
                <div className="flex justify-center">
                  <Switch
                    size="sm"
                    checked={p.isTrusted}
                    disabled={busyId === p.id}
                    aria-label={`toggle trusted for ${p.slug}`}
                    onCheckedChange={(next) => void patch(p.id, { isTrusted: next })}
                  />
                </div>
              </TableCell>
              <TableCell className="text-[11px]">
                {p.settlement && p.settlement.paidOrdersCount > 0 ? (
                  <div>
                    <p className="font-bold text-ink">{num(p.settlement.paidOrdersCount)} {text("سفارش", "ord")}</p>
                    <p className="text-[10px] text-ink-soft">
                      {num(Number(p.settlement.grossSalesToman).toLocaleString("en-US"))} T
                    </p>
                    <p className="text-[10px] text-leaf-deep">
                      {text("خالص", "net")} {num(Number(p.settlement.payoutToman).toLocaleString("en-US"))} T
                    </p>
                  </div>
                ) : (
                  <span className="text-ink-soft">—</span>
                )}
              </TableCell>
              <TableCell dir="ltr" className="font-mono text-ink-soft">{p.createdAt.slice(0, 10)}</TableCell>
              <TableCell className="text-end">
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {p.status === "pending" && (
                    <>
                      <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="font-body font-bold">
                        {text("تأیید", "approve")}
                      </Button>
                      <Button type="button" variant="destructive" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "rejected" })} className="font-body font-bold">
                        {text("رد", "reject")}
                      </Button>
                    </>
                  )}
                  {p.status === "approved" && (
                    <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "suspended" })} className="font-body font-bold">
                      {text("تعلیق", "suspend")}
                    </Button>
                  )}
                  {p.status === "suspended" && (
                    <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="font-body font-bold">
                      {text("بازگردانی", "restore")}
                    </Button>
                  )}
                  {busyId === p.id && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {/* PARTNER SETTLEMENT LEDGER */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
              PAYOUT LEDGER · SETTLEMENTS
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 font-display text-lg font-bold text-ink">
              <Banknote className="size-5 text-leaf-deep" aria-hidden />
              {text("تسویه حساب پارتنرها", "Partner Settlements")}
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              {text(
                "ماندهٔ قابل پرداخت سفارش‌های پرداخت‌شده، شماره شبا و ثبت سند واریز بانکی",
                "Unsettled net payouts for paid fulfillments, IBANs, and recorded bank settlement batches",
              )}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshSettlementOverview()}
            className="font-body text-xs font-bold"
          >
            {text("بروزرسانی دفتر تسویه", "Refresh ledger")}
          </Button>
        </div>

        {activeSettlementPartners.length === 0 ? (
          <AdminEmptyState
            icon={<ReceiptText className="mx-auto size-7 text-ink-soft" aria-hidden />}
            message={text(
              "هنوز سفارش پرداخت‌شده‌ای برای تسویه با پارتنرها ثبت نشده است.",
              "No paid partner fulfillments ready for settlement yet.",
            )}
            className="p-5"
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {activeSettlementPartners.map((item) => (
              <div
                key={item.partnerId}
                className="flex flex-col justify-between gap-3 rounded-base border-2 border-border bg-cream p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-bold text-ink">{item.businessName}</p>
                    <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-ink-soft">
                      IBAN: {item.iban || "—"}
                    </p>
                  </div>
                  <Badge variant={item.unsettledCount > 0 ? "mustard" : "success"} size="xs">
                    {item.unsettledCount > 0
                      ? `${num(item.unsettledCount)} ${text("در انتظار تسویه", "pending")}`
                      : text("تسویه‌شده", "All settled")}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 border-y border-dashed border-line py-2.5 text-xs">
                  <div>
                    <p className="text-[11px] text-ink-soft">{text("قابل پرداخت (خالص)", "Unsettled Net")}</p>
                    <p dir="ltr" className="font-mono text-sm font-bold text-brand-deep">
                      {num(formatTomanBigInt(item.unsettledNetToman))} T
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-soft">
                      {text("تسویه‌شده", "Settled")} ({num(item.settledCount)})
                    </p>
                    <p dir="ltr" className="font-mono text-sm font-bold text-leaf-deep">
                      {num(formatTomanBigInt(item.settledNetToman))} T
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-ink-soft">
                    {item.history[0]
                      ? `${text("آخرین مرجع", "Last ref")}: ${item.history[0].referenceCode}`
                      : text("بدون سابقه تسویه", "No batches yet")}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="mustard"
                    disabled={item.unsettledFulfillmentIds.length === 0}
                    onClick={() => {
                      setSettlingPartner(item);
                      setSettleRefCode("");
                      setSettleNote("");
                      setSettleError(null);
                    }}
                    className="font-body text-xs font-bold"
                  >
                    {text("ثبت تسویه", "Record settlement")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {settlementOverview.history.length > 0 && (
          <div className="space-y-2 border-t-2 border-line pt-4">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              {text("تاریخچه تسویه‌ها", "Settlement History")} ({num(settlementOverview.history.length)})
            </h3>
            <Table variant="admin" className="font-body text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead>{text("تاریخ", "Date")}</TableHead>
                  <TableHead>{text("پارتنر", "Partner")}</TableHead>
                  <TableHead>{text("تعداد سفارش", "Orders")}</TableHead>
                  <TableHead>{text("خالص واریزی", "Net Payout")}</TableHead>
                  <TableHead>{text("شبا", "IBAN")}</TableHead>
                  <TableHead>{text("کد پیگیری", "Reference")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settlementOverview.history.slice(0, 20).map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell dir="ltr" className="font-mono text-ink-soft">
                      {batch.settledAt.slice(0, 10)}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {partnerNameById.get(batch.partnerId) ?? batch.partnerId}
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono">
                      {num(batch.fulfillmentIds.length)}
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono font-bold text-leaf-deep">
                      {num(formatTomanBigInt(batch.totalNet))} T
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono text-[11px] text-ink-soft">
                      {batch.iban || "—"}
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono font-bold">
                      {batch.referenceCode}
                      {batch.note ? (
                        <span className="block font-body text-[10px] font-normal text-ink-soft">
                          {batch.note}
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Surface>

      {/* RECORD SETTLEMENT DIALOG */}
      <Dialog open={!!settlingPartner} onOpenChange={(o) => !o && setSettlingPartner(null)}>
        <DialogContent className="max-w-md surface-raised" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-base font-bold">
              <Banknote className="size-4 text-leaf-deep" aria-hidden />
              {text("ثبت تسویه حساب پارتنر", "Record Partner Settlement")}
            </DialogTitle>
          </DialogHeader>
          {settlingPartner && (
            <form onSubmit={onRecordSettlement} className="space-y-3">
              <div className="space-y-1 rounded-base border-2 border-line bg-cream p-3 text-xs">
                <p className="font-bold text-ink">{settlingPartner.businessName}</p>
                <p dir="ltr" className="font-mono text-[11px] text-ink-soft">
                  IBAN: {settlingPartner.iban || "—"}
                </p>
                <p className="pt-1 text-ink-soft">
                  {num(settlingPartner.unsettledCount)} {text("سفارش پرداخت‌شده", "paid fulfillments")} ·{" "}
                  <strong dir="ltr" className="font-mono text-leaf-deep">
                    {num(formatTomanBigInt(settlingPartner.unsettledNetToman))} T
                  </strong>
                </p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="settle-ref" className="font-body text-xs font-bold">
                  {text("شماره پیگیری واریز بانکی (شبا / پایا / ساتنا)*", "Bank Transfer Reference Code*")}
                </Label>
                <Input
                  id="settle-ref"
                  dir="ltr"
                  required
                  minLength={2}
                  maxLength={120}
                  value={settleRefCode}
                  onChange={(e) => setSettleRefCode(e.target.value)}
                  placeholder="PAYA-2026-001234"
                  className="bg-cream font-mono text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="settle-note" className="font-body text-xs font-bold">
                  {text("یادداشت مالی (اختیاری)", "Settlement Note (optional)")}
                </Label>
                <Textarea
                  id="settle-note"
                  rows={2}
                  maxLength={500}
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  className="bg-cream font-body text-xs"
                />
              </div>
              {settleError && (
                <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-body text-xs text-brand-deep">
                  {settleError}
                </p>
              )}
              <DialogFooter>
                <Button type="submit" variant="success" disabled={settleBusy || settleRefCode.trim().length < 2} className="w-full font-body text-xs font-bold">
                  {settleBusy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : text("تأیید و ثبت تسویه", "Confirm & Record Payout")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* CREATE PARTNER DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto surface-raised" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-base font-bold">
              <Handshake className="size-4 text-brand-deep" aria-hidden />
              {text("ساخت حساب همکار تجاری (پارتنر)", "Provision Partner Account")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={onCreatePartner} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cp-name" className="font-body text-xs font-bold">{text("نام شخص مسئول", "Owner name")}</Label>
                <Input id="cp-name" value={pName} onChange={(e) => setPName(e.target.value)} required minLength={2} maxLength={40} className="bg-cream font-body text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-biz" className="font-body text-xs font-bold">{text("نام برند / کسب‌وکار", "Business name")}</Label>
                <Input id="cp-biz" value={pBusiness} onChange={(e) => setPBusiness(e.target.value)} required minLength={2} maxLength={120} className="bg-cream font-body text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-email" className="font-body text-xs font-bold">{text("ایمیل ورود", "Login email")}</Label>
                <Input id="cp-email" dir="ltr" type="email" value={pEmail} onChange={(e) => setPEmail(e.target.value)} required className="bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-user" className="font-body text-xs font-bold">{text("نام کاربری (انگلیسی)", "Username")}</Label>
                <Input id="cp-user" dir="ltr" value={pUsername} onChange={(e) => setPUsername(e.target.value.toLowerCase())} required minLength={3} maxLength={30} placeholder="partner_brand" className="bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-pw" className="font-body text-xs font-bold">{text("رمز عبور (خالی = تولید خودکار)", "Password (empty = auto)")}</Label>
                <div className="relative">
                  <Input id="cp-pw" dir="ltr" type={showPw ? "text" : "password"} value={pPassword} onChange={(e) => setPPassword(e.target.value)} minLength={8} maxLength={72} className="bg-cream pe-9 font-mono text-sm" />
                  <button type="button" onClick={() => setShowPw((v) => !v)} aria-label="Toggle password" className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-comm" className="font-body text-xs font-bold">{text("نرخ کمیسیون (%)", "Commission (%)")}</Label>
                <Input id="cp-comm" dir="ltr" type="number" min={0} max={50} value={pCommission} onChange={(e) => setPCommission(e.target.value)} className="bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-slug" className="font-body text-xs font-bold">{text("اسلاگ صفحه برند (اختیاری)", "Brand slug (optional)")}</Label>
                <Input id="cp-slug" dir="ltr" value={pSlug} onChange={(e) => setPSlug(e.target.value)} placeholder="brand-name" className="bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-ig" className="font-body text-xs font-bold">{text("اینستاگرام (اختیاری)", "Instagram (optional)")}</Label>
                <Input id="cp-ig" dir="ltr" value={pInstagram} onChange={(e) => setPInstagram(e.target.value)} placeholder="@brand" className="bg-cream font-mono text-sm" />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cp-web" className="font-body text-xs font-bold">{text("وب‌سایت https:// (اختیاری)", "Website URL (optional)")}</Label>
              <Input id="cp-web" dir="ltr" value={pWebsite} onChange={(e) => setPWebsite(e.target.value)} placeholder="https://example.com" className="bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cp-bio" className="font-body text-xs font-bold">{text("معرفی کوتاه برند (اختیاری)", "Short bio (optional)")}</Label>
              <Textarea id="cp-bio" rows={2} value={pBioFa} onChange={(e) => setPBioFa(e.target.value)} className="bg-cream font-body text-xs" />
            </div>
            {verticals.length > 0 && (
              <div className="space-y-1.5">
                <span className="block font-body text-xs font-bold">{text("دنیاهای مرتبط", "Verticals")}</span>
                <div className="flex flex-wrap gap-1.5">
                  {verticals.map((v) => {
                    const active = pVerticals.includes(v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => toggleCreateVertical(v.id)}
                        className={`cursor-pointer rounded-base border-2 px-2.5 py-1 font-body text-xs font-bold transition-colors ${
                          active ? "border-border bg-mustard text-ink-on-accent" : "border-border/50 bg-cream text-ink-soft hover:text-ink"
                        }`}
                      >
                        {isFa ? v.nameFa : v.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {createError && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-body text-xs text-brand-deep">
                {createError}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={createBusy} className="w-full font-body text-xs font-bold">
                {createBusy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : text("ساخت همکار تاییدشده و نمایش رمز ورود", "Create Partner & Reveal Credentials")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* SHARE PARTNER CREDENTIALS DIALOG */}
      <Dialog open={!!createdCreds} onOpenChange={(o) => !o && setCreatedCreds(null)}>
        <DialogContent className="max-w-sm surface-raised" dir={dir}>
          <DialogHeader>
            <DialogTitle className="font-display text-base font-bold">
              {text("اطلاعات ورود همکار آماده است", "Partner Login Credentials")}
            </DialogTitle>
          </DialogHeader>
          <p className="font-body text-xs leading-6 text-ink-soft">
            {text(
              "این همکار به‌صورت مستقیم تایید شده است و با اطلاعات زیر می‌تواند از صفحه ورود همکاران وارد شود:",
              "Partner account is approved and ready to sign in:",
            )}
          </p>
          <div dir="ltr" className="space-y-1.5 rounded-base border-2 border-border bg-cream p-3 font-mono text-xs">
            <p><span className="text-ink-soft">Login URL: </span><strong>{createdCreds?.loginUrl}</strong></p>
            <p><span className="text-ink-soft">Username: </span><strong>{createdCreds?.username}</strong></p>
            <p><span className="text-ink-soft">Email: </span><strong>{createdCreds?.email}</strong></p>
            <p><span className="text-ink-soft">Password: </span><strong>{createdCreds?.password}</strong></p>
          </div>
          <Button type="button" variant="mustard" onClick={onCopyCredentials} className="w-full gap-2 font-body text-xs font-bold">
            {copiedCreds ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copiedCreds ? text("کپی شد", "Copied") : text("کپی مشخصات ورود پارتنر", "Copy partner credentials")}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
