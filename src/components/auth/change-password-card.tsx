"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { signOut } from "next-auth/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { isValidNewPassword } from "@/lib/password-policy";

/**
 * ChangePasswordCard (R5a) — shared by /me and /admin/settings.
 * current + new + confirm → POST /api/auth/change-password → re-hash +
 * sessionVersion bump (all existing sessions expire, so the user signs in
 * again with the new password).
 */
export function ChangePasswordCard({ tone = "site" }: { tone?: "site" | "admin" }) {
  const { isFa } = useLanguage();
  const ui = UI.me as Record<string, string>;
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
    if (!isValidNewPassword(next)) {
      setError(isFa ? ui.password_min_error_fa : ui.password_min_error_en);
      return;
    }
    if (next !== confirm) {
      setError(isFa ? ui.password_match_error_fa : ui.password_match_error_en);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = (await res.json()) as { error?: string; message_fa?: string; message_en?: string };
      if (res.ok) {
        toast({
          title: isFa ? ui.password_success_title_fa : ui.password_success_title_en,
          description: isFa ? ui.password_success_sub_fa : ui.password_success_sub_en,
        });
        setCurrent("");
        setNext("");
        setConfirm("");
        setOpen(false);
        await signOut({ redirect: false }).catch(() => undefined);
        router.replace("/login");
      } else if (res.status === 403) {
        setError((isFa ? data.message_fa : data.message_en) ?? (isFa ? "گذرواژهٔ فعلی درست نیست." : "Current password is incorrect."));
      } else if (res.status === 401) {
        toast({ title: isFa ? ui.password_session_expired_fa : ui.password_session_expired_en, variant: "destructive" });
        if (tone === "admin") router.push("/admin/login");
        else router.push("/login");
      } else {
        setError(isFa ? "خطا — دوباره تلاش کنید." : "Something went wrong. Please try again.");
      }
    } catch {
      setError(isFa ? ui.password_network_error_fa : ui.password_network_error_en);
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
        className="flex min-h-[44px] w-full items-center gap-2 border-2 border-ink bg-surface px-3 py-2 text-sm shadow-hard-sm transition-colors hover:bg-surface-dim"
      >
        <KeyRound className="h-4 w-4 text-brand" aria-hidden />
        {isFa ? ui.password_change_fa : ui.password_change_en}
      </button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 surface-raised-sm p-4"
      aria-label={isFa ? ui.password_change_fa : ui.password_change_en}
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <KeyRound className="h-4 w-4 text-brand" aria-hidden />
          {isFa ? ui.password_change_fa : ui.password_change_en}
        </h3>
        <button type="button" onClick={() => setOpen(false)} aria-label={isFa ? "بستن" : "Close"} className="font-mono text-xs text-ink-soft hover:text-ink">
          ✕
        </button>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`cp-current-${tone}`} className={labelCls}>
          {isFa ? ui.password_current_fa : ui.password_current_en}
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
          {isFa ? ui.password_new_fa : ui.password_new_en}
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
            aria-label={showPw ? (isFa ? "پنهان‌کردن گذرواژه" : "Hide password") : (isFa ? "نمایش گذرواژه" : "Show password")}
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
          {isFa ? ui.password_repeat_fa : ui.password_repeat_en}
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
        className="h-10 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : isFa ? ui.password_save_fa : ui.password_save_en}
      </Button>
    </form>
  );
}
