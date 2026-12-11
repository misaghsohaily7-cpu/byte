"use client";

import { useState } from "react";
import { Plus, RefreshCw, Tag, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type { CouponKind, CouponRecord, CouponScope } from "@/lib/coupons";

type CouponDraft = {
  code: string;
  kind: CouponKind;
  value: string;
  scope: CouponScope;
  labelFa: string;
  labelEn: string;
  minSubtotalToman: string;
  maxDiscountToman: string;
  maxRedemptions: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
};

const EMPTY_DRAFT: CouponDraft = {
  code: "",
  kind: "percent",
  value: "10",
  scope: "all",
  labelFa: "",
  labelEn: "",
  minSubtotalToman: "",
  maxDiscountToman: "",
  maxRedemptions: "",
  startsAt: "",
  endsAt: "",
  active: true,
};

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString().slice(0, 16);
}

export function CouponsAdminPanel({ initialCoupons }: { initialCoupons: CouponRecord[] }) {
  const { dir, text, num } = useAdminLang();
  const { toast } = useToast();
  const [coupons, setCoupons] = useState<CouponRecord[]>(initialCoupons);
  const [draft, setDraft] = useState<CouponDraft>(EMPTY_DRAFT);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);

  async function reloadCoupons() {
    setReloading(true);
    try {
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { coupons: CouponRecord[] };
      setCoupons(data.coupons ?? []);
    } catch {
      toast({
        title: text("بارگذاری کدهای تخفیف ناموفق بود.", "Could not reload coupons."),
        variant: "destructive",
      });
    } finally {
      setReloading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...(editingCode ? { originalCode: editingCode } : {}),
        code: draft.code.trim().toUpperCase(),
        kind: draft.kind,
        value: Number(draft.value),
        scope: draft.scope,
        labelFa: draft.labelFa.trim(),
        labelEn: draft.labelEn.trim(),
        minSubtotalToman: draft.minSubtotalToman.trim() ? Number(draft.minSubtotalToman) : null,
        maxDiscountToman: draft.maxDiscountToman.trim() ? Number(draft.maxDiscountToman) : null,
        maxRedemptions: draft.maxRedemptions.trim() ? Number(draft.maxRedemptions) : null,
        startsAt: draft.startsAt.trim() ? new Date(draft.startsAt).toISOString() : null,
        endsAt: draft.endsAt.trim() ? new Date(draft.endsAt).toISOString() : null,
        active: draft.active,
      };
      const res = await fetch("/api/admin/coupons", {
        method: editingCode ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { coupon?: CouponRecord; error?: string };
      if (!res.ok || !data.coupon) {
        throw new Error(
          data.error === "coupon_already_exists"
            ? text("این کد تخفیف قبلاً ثبت شده است.", "A coupon with this code already exists.")
            : text("اطلاعات کد تخفیف معتبر نیست.", "Invalid coupon settings. Check ranges and dates."),
        );
      }
      setCoupons((prev) => {
        const filtered = prev.filter((c) => c.code !== (editingCode ?? data.coupon!.code));
        return [data.coupon!, ...filtered];
      });
      setDraft(EMPTY_DRAFT);
      setEditingCode(null);
      toast({
        title: editingCode
          ? text("کد تخفیف به‌روزرسانی شد.", "Coupon updated.")
          : text("کد تخفیف جدید ساخته شد.", "Coupon created."),
      });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("ذخیره کد تخفیف ناموفق بود.", "Could not save coupon."),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(coupon: CouponRecord) {
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalCode: coupon.code,
          code: coupon.code,
          kind: coupon.kind,
          value: coupon.value,
          scope: coupon.scope,
          labelFa: coupon.labelFa,
          labelEn: coupon.labelEn,
          minSubtotalToman: coupon.minSubtotalToman,
          maxDiscountToman: coupon.maxDiscountToman,
          maxRedemptions: coupon.maxRedemptions,
          startsAt: coupon.startsAt,
          endsAt: coupon.endsAt,
          active: !coupon.active,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { coupon?: CouponRecord };
      if (!res.ok || !data.coupon) throw new Error();
      setCoupons((prev) => prev.map((c) => (c.code === coupon.code ? data.coupon! : c)));
    } catch {
      toast({
        title: text("تغییر وضعیت کد تخفیف انجام نشد.", "Could not toggle coupon status."),
        variant: "destructive",
      });
    }
  }

  async function handleDelete(code: string) {
    try {
      const res = await fetch(`/api/admin/coupons?code=${encodeURIComponent(code)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setCoupons((prev) => prev.filter((c) => c.code !== code));
      if (editingCode === code) {
        setEditingCode(null);
        setDraft(EMPTY_DRAFT);
      }
      toast({ title: text("کد تخفیف حذف شد.", "Coupon deleted.") });
    } catch {
      toast({
        title: text("حذف کد تخفیف انجام نشد.", "Could not delete coupon."),
        variant: "destructive",
      });
    }
  }

  function startEdit(coupon: CouponRecord) {
    setEditingCode(coupon.code);
    setDraft({
      code: coupon.code,
      kind: coupon.kind,
      value: String(coupon.value),
      scope: coupon.scope,
      labelFa: coupon.labelFa,
      labelEn: coupon.labelEn,
      minSubtotalToman: coupon.minSubtotalToman != null ? String(coupon.minSubtotalToman) : "",
      maxDiscountToman: coupon.maxDiscountToman != null ? String(coupon.maxDiscountToman) : "",
      maxRedemptions: coupon.maxRedemptions != null ? String(coupon.maxRedemptions) : "",
      startsAt: toDateTimeLocal(coupon.startsAt),
      endsAt: toDateTimeLocal(coupon.endsAt),
      active: coupon.active,
    });
  }

  return (
    <Surface variant="raised" dir={dir} className="space-y-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold sm:text-lg">
            <Tag className="size-4 text-brand-deep" aria-hidden />
            {text("مدیریت کدهای تخفیف (کلاب و فروشگاه)", "Discount & Coupon Codes (Club + Shop)")}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            {text(
              "تخفیف‌های درصدی (۱ تا ۹۰٪) یا مبلغ ثابت تومانی با سقف مصرف، حداقل خرید و تاریخ اعتبار.",
              "Create percentage (1–90%) or fixed Toman coupons with scope, limits, and validity windows.",
            )}
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void reloadCoupons()} disabled={reloading}>
          <RefreshCw className="size-3.5" aria-hidden />
          {text("بروزرسانی", "Refresh")}
        </Button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3 rounded-base border border-border/50 bg-cream p-4 sm:grid-cols-3">
        <label className="space-y-1 font-body text-xs font-bold">
          {text("کد تخفیف (انگلیسی)", "Coupon code")}
          <Input
            dir="ltr"
            required
            placeholder="BYTE20"
            value={draft.code}
            onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value.toUpperCase() }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("نوع تخفیف", "Discount kind")}
          <Select
            value={draft.kind}
            onValueChange={(value) => setDraft((d) => ({ ...d, kind: value as CouponKind }))}
          >
            <SelectTrigger className="bg-surface text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="percent">{text("درصدی (۱ تا ۹۰٪)", "Percent (1–90%)")}</SelectItem>
              <SelectItem value="fixed_toman">{text("مبلغ ثابت (تومان)", "Fixed amount (Toman)")}</SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {draft.kind === "percent" ? text("درصد تخفیف", "Percent (1–90)") : text("مبلغ تخفیف (تومان)", "Discount (Toman)")}
          <Input
            dir="ltr"
            type="number"
            required
            min={draft.kind === "percent" ? 1 : 1000}
            max={draft.kind === "percent" ? 90 : 500_000_000}
            value={draft.value}
            onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("دامنه کاربرد", "Scope")}
          <Select
            value={draft.scope}
            onValueChange={(value) => setDraft((d) => ({ ...d, scope: value as CouponScope }))}
          >
            <SelectTrigger className="bg-surface text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{text("همه (کلاب + فروشگاه)", "All (Club + Shop)")}</SelectItem>
              <SelectItem value="club">{text("فقط اشتراک کلاب", "Club membership only")}</SelectItem>
              <SelectItem value="shop">{text("فقط فروشگاه", "Shop orders only")}</SelectItem>
            </SelectContent>
          </Select>
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("عنوان فارسی (اختیاری)", "Label FA (optional)")}
          <Input
            dir="rtl"
            placeholder="تخفیف افتتاحیه"
            value={draft.labelFa}
            onChange={(e) => setDraft((d) => ({ ...d, labelFa: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("عنوان انگلیسی (اختیاری)", "Label EN (optional)")}
          <Input
            dir="ltr"
            placeholder="Launch promo"
            value={draft.labelEn}
            onChange={(e) => setDraft((d) => ({ ...d, labelEn: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("حداقل مبلغ سبد (تومان)", "Min subtotal (Toman)")}
          <Input
            dir="ltr"
            type="number"
            min={0}
            placeholder="0"
            value={draft.minSubtotalToman}
            onChange={(e) => setDraft((d) => ({ ...d, minSubtotalToman: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("سقف تخفیف (تومان)", "Max discount cap (Toman)")}
          <Input
            dir="ltr"
            type="number"
            min={1000}
            placeholder="200000"
            value={draft.maxDiscountToman}
            onChange={(e) => setDraft((d) => ({ ...d, maxDiscountToman: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("حداکثر تعداد استفاده", "Max redemptions")}
          <Input
            dir="ltr"
            type="number"
            min={1}
            placeholder="100"
            value={draft.maxRedemptions}
            onChange={(e) => setDraft((d) => ({ ...d, maxRedemptions: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("شروع اعتبار (UTC)", "Starts at")}
          <Input
            dir="ltr"
            type="datetime-local"
            value={draft.startsAt}
            onChange={(e) => setDraft((d) => ({ ...d, startsAt: e.target.value }))}
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          {text("پایان اعتبار (UTC)", "Ends at")}
          <Input
            dir="ltr"
            type="datetime-local"
            value={draft.endsAt}
            onChange={(e) => setDraft((d) => ({ ...d, endsAt: e.target.value }))}
          />
        </label>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
            <Switch
              checked={draft.active}
              onCheckedChange={(active) => setDraft((d) => ({ ...d, active }))}
            />
            <span>{text("فعال", "Active")}</span>
          </label>
          <div className="flex items-center gap-2">
            {editingCode && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingCode(null);
                  setDraft(EMPTY_DRAFT);
                }}
              >
                {text("انصراف", "Cancel")}
              </Button>
            )}
            <Button type="submit" size="sm" variant="mustard" disabled={saving}>
              <Plus className="size-3.5" aria-hidden />
              {editingCode ? text("ذخیره تغییرات", "Update") : text("افزودن کد", "Create")}
            </Button>
          </div>
        </div>
      </form>

      {coupons.length === 0 ? (
        <p className="rounded-base border-2 border-dashed border-line p-4 text-center text-xs text-ink-soft">
          {text("هنوز کد تخفیفی ثبت نشده است.", "No discount codes created yet.")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-base border border-border/60">
          <table className="w-full min-w-[640px] border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-border/60 bg-surface-dim">
                <th className="p-2.5 text-start font-bold">{text("کد", "Code")}</th>
                <th className="p-2.5 text-start font-bold">{text("مقدار", "Value")}</th>
                <th className="p-2.5 text-start font-bold">{text("دامنه", "Scope")}</th>
                <th className="p-2.5 text-start font-bold">{text("مصرف", "Uses")}</th>
                <th className="p-2.5 text-start font-bold">{text("وضعیت", "Status")}</th>
                <th className="p-2.5 text-end font-bold">{text("اقدامات", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {coupons.map((coupon) => (
                <tr key={coupon.code} className="bg-surface">
                  <td className="p-2.5 font-mono font-bold" dir="ltr">
                    {coupon.code}
                    {coupon.labelFa && (
                      <span className="ms-2 font-body text-[11px] font-normal text-ink-soft" dir="auto">
                        {coupon.labelFa}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 font-mono">
                    {coupon.kind === "percent"
                      ? `${num(coupon.value)}%`
                      : `${num(coupon.value)} ${text("تومان", "Toman")}`}
                    {coupon.maxDiscountToman != null && (
                      <span className="block text-[10px] text-ink-soft">
                        {text("سقف:", "Cap:")} {num(coupon.maxDiscountToman)}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5">
                    <Badge variant="outline" size="xs">
                      {coupon.scope === "all"
                        ? text("همه", "All")
                        : coupon.scope === "club"
                          ? text("کلاب", "Club")
                          : text("فروشگاه", "Shop")}
                    </Badge>
                  </td>
                  <td className="p-2.5 font-mono">
                    {num(coupon.usedCount)}
                    {coupon.maxRedemptions != null ? ` / ${num(coupon.maxRedemptions)}` : " / ∞"}
                  </td>
                  <td className="p-2.5">
                    <Switch
                      checked={coupon.active}
                      onCheckedChange={() => void toggleActive(coupon)}
                      aria-label={coupon.code}
                    />
                  </td>
                  <td className="p-2.5 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <Button type="button" size="xs" variant="outline" onClick={() => startEdit(coupon)}>
                        {text("ویرایش", "Edit")}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7 text-brand-deep hover:bg-brand-deep hover:text-cream"
                        onClick={() => void handleDelete(coupon.code)}
                        aria-label={`${text("حذف", "Delete")} ${coupon.code}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Surface>
  );
}
