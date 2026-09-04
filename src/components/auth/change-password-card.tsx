"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { useSession } from "next-auth/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * ChangePasswordCard (R5a) — shared by /me and /admin/settings.
 * current + new + confirm → POST /api/auth/change-password → re-hash +
 * sessionVersion bump (OTHER sessions bounce; this one survives via the
 * jwt update() refresh — update() is called on success).
 */
export function ChangePasswordCard({ tone = "site" }: { tone?: "site" | "admin" }) {
  const { update } = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 8) {
      setError("رمز جدید حداقل ۸ کاراکتر است.");
      return;
    }
    if (next !== confirm) {
      setError("تکرار رمز مطابقت ندارد.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next.trim() }),
      });
      const data = (await res.json()) as { error?: string; message_fa?: string };
      if (res.ok) {
        await update(); // jwt callback refreshes this session's sver
        setCurrent("");
        setNext("");
        setConfirm("");
        setOpen(false);
        toast({
          title: "رمز عوض شد",
          description: "نشست‌های دیگر روی بخش‌های حساس بسته شد.",
        });
      } else if (res.status === 403) {
        setError(data.message_fa ?? "رمز فعلی درست نیست.");
      } else if (res.status === 401) {
        toast({ title: "نشست منقضی شد", description: "دوباره وارد شوید.", variant: "destructive" });
        if (tone === "admin") router.push("/admin/login");
        else router.push("/login");
      } else {
        setError(data.message_fa ?? "خطا — دوباره تلاش کنید.");
      }
    } catch {
      setError("خطای شبکه — سرور در دسترس نیست.");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    tone === "admin"
      ? "h-12 border-2 border-ink bg-cream font-mono text-xs"
      : "h-10 border-2 border-ink bg-cream text-sm";
  const labelCls =
    tone === "admin"
      ? "font-mono text-[10px] uppercase tracking-wider text-ink-soft"
      : "font-mono text-xs uppercase tracking-wider text-ink-soft";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[40px] w-full items-center gap-2 border-2 border-ink bg-surface px-3 py-2 text-sm shadow-hard-sm transition-colors hover:bg-surface-dim"
      >
        <KeyRound className="h-4 w-4 text-brand" aria-hidden />
        تغییر رمز عبور
      </button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 border-2 border-ink bg-surface p-4 shadow-hard-sm"
      aria-label="تغییر رمز عبور"
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <KeyRound className="h-4 w-4 text-brand" aria-hidden />
          تغییر رمز عبور
        </h3>
        <button type="button" onClick={() => setOpen(false)} aria-label="بستن" className="font-mono text-xs text-ink-soft hover:text-ink">
          ✕
        </button>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`cp-current-${tone}`} className={labelCls}>
          رمز فعلی
        </Label>
        <Input
          id={`cp-current-${tone}`}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
          className={inputCls}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`cp-new-${tone}`} className={labelCls}>
          رمز جدید (حداقل ۸)
        </Label>
        <div className="relative">
          <Input
            id={`cp-new-${tone}`}
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
            minLength={8}
            maxLength={72}
            className={cn(inputCls, tone === "admin" ? "pl-9" : "pl-10")}
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "پنهان" : "نمایش"}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 p-3 text-ink-soft hover:text-ink",
              tone === "admin" ? "left-2" : "left-2.5",
            )}
          >
            {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`cp-confirm-${tone}`} className={labelCls}>
          تکرار رمز جدید
        </Label>
        <Input
          id={`cp-confirm-${tone}`}
          type={showPw ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          minLength={8}
          maxLength={72}
          className={inputCls}
        />
      </div>
      {error && (
        <p role="alert" className="border-2 border-brand bg-brand/10 p-2 text-xs text-brand-deep">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy}
        className="h-10 w-full border-2 border-ink bg-brand font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "ذخیرهٔ رمز جدید"}
      </Button>
    </form>
  );
}
