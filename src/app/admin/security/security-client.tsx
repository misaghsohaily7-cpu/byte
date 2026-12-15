"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShieldCheck, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SecurityStatus = {
  enabled: boolean;
  recoveryCodesRemaining: number;
  currentSessionId: string;
  sessions: Array<{ id: string; userAgent: string | null; createdAt: string; lastSeenAt: string; expiresAt: string; mfaVerifiedAt: string | null }>;
};

async function fetchSecurityStatus(signal?: AbortSignal): Promise<SecurityStatus> {
  const response = await fetch("/api/admin/security/mfa", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load admin security status.");
  return response.json();
}

export function AdminSecurityClient() {
  const router = useRouter();
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recoveryToken, setRecoveryToken] = useState("");
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStatus = useCallback(async () => {
    setStatus(await fetchSecurityStatus());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchSecurityStatus(controller.signal)
      .then((nextStatus) => {
        if (!controller.signal.aborted) setStatus(nextStatus);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setError(error instanceof Error ? error.message : "Could not load admin security status.");
        }
      });
    return () => controller.abort();
  }, []);

  async function submit(action: "begin" | "confirm" | "verify" | "disable" | "recover", extra: Record<string, string> = {}) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/security/mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error === "locked" ? "تلاش‌های ناموفق زیاد بود؛ ۱۵ دقیقه بعد دوباره امتحان کن." : "درخواست انجام نشد؛ اطلاعات را بررسی کن و دوباره تلاش کن.");
      if (action === "begin") { setSecret(result.secret); setOtpauthUrl(result.otpauthUrl); setNotice("این کلید را در برنامهٔ رمزساز وارد کن، سپس کد شش‌رقمی را تأیید کن."); }
      else if (action === "confirm") { setRecoveryCodes(result.recoveryCodes ?? []); setSecret(""); setOtpauthUrl(""); setStatus((old) => old ? { ...old, enabled: true, recoveryCodesRemaining: result.recoveryCodes?.length ?? 0, sessions: old.sessions.map((item) => item.id === old.currentSessionId ? { ...item, mfaVerifiedAt: new Date().toISOString() } : item) } : old); setNotice("تأیید دومرحله‌ای فعال شد. کدهای بازیابی را همین حالا در جای امن ذخیره کن."); setCode(""); setPassword(""); }
      else if (action === "verify") { router.replace("/admin"); router.refresh(); return; }
      else if (action === "disable" || action === "recover") { await signOut({ callbackUrl: "/admin/login" }); return; }
      await loadStatus();
    } catch (e) { setError(e instanceof Error ? e.message : "درخواست انجام نشد."); }
    finally { setBusy(false); }
  }

  async function revokeSession(sessionId: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/security/sessions", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId }) });
      if (!response.ok) throw new Error("نشست پیدا نشد یا قبلاً لغو شده است.");
      if (sessionId === status?.currentSessionId) { await signOut({ callbackUrl: "/admin/login" }); return; }
      await loadStatus();
      setNotice("نشست لغو شد.");
    } catch (e) { setError(e instanceof Error ? e.message : "لغو نشست انجام نشد."); }
    finally { setBusy(false); }
  }

  function continueWithoutMfa() {
    router.replace("/admin");
    router.refresh();
  }

  if (!status) return <main dir="rtl" className="mx-auto min-h-screen max-w-3xl p-6"><p>در حال بارگذاری تنظیمات امنیت...</p></main>;
  const currentVerified = status.sessions.some((item) => item.id === status.currentSessionId && item.mfaVerifiedAt);

  return (
    <main dir="rtl" className="mx-auto min-h-screen w-full max-w-4xl px-4 py-8 text-ink sm:px-8">
      <header className="mb-6 border-2 border-border bg-surface p-5 shadow-hard-sm">
        <div className="flex items-center gap-3"><ShieldCheck aria-hidden className="h-6 w-6 text-brand" /><p className="font-mono text-xs tracking-widest">BYTE / SECURITY</p></div>
        <h1 className="mt-3 text-2xl font-extrabold">امنیت پنل مدیریت</h1>
        <p className="mt-2 text-sm text-ink-soft">ورود مدیر با نشست امن و قابل لغو محافظت می‌شود. تأیید دومرحله‌ای اختیاری است و می‌توانی هر زمان فعالش کنی.</p>
      </header>

      {(error || notice) && <p role={error ? "alert" : "status"} className={`mb-4 border-2 p-3 text-sm ${error ? "border-brand bg-brand/10 text-brand-deep" : "border-mustard bg-mustard/15 text-ink"}`}>{error || notice}</p>}

      {recoveryCodes.length > 0 && <section className="mb-6 border-2 border-mustard bg-mustard/15 p-5">
        <h2 className="font-bold">کدهای بازیابی (فقط همین یک‌بار)</h2>
        <p className="my-2 text-sm">هر کد فقط یک‌بار کار می‌کند. آن‌ها را خارج از این دستگاه امن نگه دار.</p>
        <div dir="ltr" className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">{recoveryCodes.map((item) => <code key={item} className="border border-border bg-surface p-2 text-center">{item}</code>)}</div>
        <Button type="button" className="mt-4" onClick={() => navigator.clipboard.writeText(recoveryCodes.join("\n"))}>کپی کدها</Button>
      </section>}

      {!status.enabled ? <section className="border-2 border-border bg-surface p-5 shadow-hard-sm">
        <h2 className="text-lg font-bold">فعال‌سازی تأیید دومرحله‌ای</h2>
        <p className="my-2 text-sm text-ink-soft">اگر می‌خواهی امنیت بیشتری داشته باشی، از یک برنامهٔ رمزساز سازگار با TOTP استفاده کن. BYTE کلید را رمزگذاری‌شده ذخیره می‌کند.</p>
        {!secret ? <form onSubmit={(event) => { event.preventDefault(); void submit("begin", { password }); }} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div><Label htmlFor="mfa-password">رمز فعلی مدیر</Label><Input id="mfa-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
          <Button disabled={busy}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "شروع راه‌اندازی"}</Button>
        </form> : <div className="mt-4 space-y-4">
          <div className="border border-ink/30 bg-cream p-3"><p className="text-xs text-ink-soft">کلید ورود دستی</p><code dir="ltr" className="mt-1 block break-all font-mono text-lg font-bold">{secret}</code></div>
          <details><summary className="cursor-pointer text-sm underline">نمایش نشانی برنامهٔ رمزساز</summary><code dir="ltr" className="mt-2 block break-all text-xs">{otpauthUrl}</code></details>
          <form onSubmit={(event) => { event.preventDefault(); void submit("confirm", { password, code }); }} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div><Label htmlFor="mfa-confirm-password">رمز فعلی</Label><Input id="mfa-confirm-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
            <div><Label htmlFor="mfa-confirm-code">کد شش‌رقمی برنامه</Label><Input id="mfa-confirm-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required /></div>
            <Button disabled={busy}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "تأیید و فعال‌سازی"}</Button>
          </form>
        </div>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/15 pt-4">
          <p className="text-sm text-ink-soft">می‌توانی بدون فعال‌کردن تأیید دومرحله‌ای هم وارد پنل شوی.</p>
          <Button type="button" variant="outline" onClick={continueWithoutMfa}>ادامه بدون تأیید دومرحله‌ای</Button>
        </div>
      </section> : !currentVerified ? <section className="border-2 border-border bg-surface p-5 shadow-hard-sm">
        <h2 className="text-lg font-bold">تأیید ورود مدیر</h2>
        <p className="my-2 text-sm text-ink-soft">کد برنامهٔ رمزساز یا یکی از کدهای بازیابی استفاده‌نشده را وارد کن.</p>
        <form onSubmit={(event) => { event.preventDefault(); void submit("verify", { code }); }} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div><Label htmlFor="mfa-login-code">کد یک‌بارمصرف یا بازیابی</Label><Input id="mfa-login-code" dir="ltr" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required /></div>
          <Button disabled={busy}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "تأیید و ورود به پنل"}</Button>
        </form>
        <details className="mt-5 border-t border-ink/15 pt-4"><summary className="cursor-pointer text-sm">عامل دوم را از دست داده‌ام</summary>
          <p className="my-2 text-xs text-ink-soft">بازیابی اضطراری فقط با رمز فعلی و مقدار `ADMIN_MFA_RECOVERY_TOKEN` تنظیم‌شده توسط مدیر سرور انجام می‌شود و همهٔ نشست‌ها را لغو می‌کند.</p>
          <form onSubmit={(event) => { event.preventDefault(); void submit("recover", { password, recoveryToken }); }} className="grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="mfa-recovery-password">رمز فعلی مدیر</Label><Input id="mfa-recovery-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
            <div><Label htmlFor="mfa-recovery-token">توکن بازیابی سرور</Label><Input id="mfa-recovery-token" type="password" value={recoveryToken} onChange={(event) => setRecoveryToken(event.target.value)} required /></div>
            <Button disabled={busy} className="sm:col-span-2">لغو عامل دوم و همهٔ نشست‌ها</Button>
          </form>
        </details>
      </section> : <section className="space-y-5">
        <div className="border-2 border-mustard bg-mustard/10 p-4"><p className="font-bold">تأیید دومرحله‌ای فعال است</p><p className="mt-1 text-sm">کد بازیابی باقی‌مانده: {status.recoveryCodesRemaining}</p></div>
        <div className="border-2 border-border bg-surface p-5 shadow-hard-sm">
          <h2 className="text-lg font-bold">نشست‌های فعال مدیر</h2>
          <ul className="mt-4 space-y-3">{status.sessions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-ink/25 p-3">
            <div className="min-w-0"><p className="flex items-center gap-2 font-bold"><Smartphone className="h-4 w-4" />{item.id === status.currentSessionId ? "این نشست" : "نشست دیگر"}</p><p dir="ltr" className="mt-1 truncate text-xs text-ink-soft">{item.userAgent || "مرورگر نامشخص"}</p><time className="mt-1 block text-xs text-ink-soft">ورود: {new Date(item.createdAt).toLocaleString("fa-IR")}</time></div>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void revokeSession(item.id)} aria-label="لغو نشست"><X className="h-4 w-4" /></Button>
          </li>)}</ul>
        </div>
        <details className="border-2 border-border bg-surface p-5"><summary className="cursor-pointer font-bold">غیرفعال‌کردن تأیید دومرحله‌ای</summary>
          <form onSubmit={(event) => { event.preventDefault(); void submit("disable", { password, code }); }} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><Label htmlFor="mfa-disable-password">رمز فعلی</Label><Input id="mfa-disable-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
            <div><Label htmlFor="mfa-disable-code">کد TOTP یا بازیابی</Label><Input id="mfa-disable-code" value={code} onChange={(event) => setCode(event.target.value)} required /></div>
            <Button disabled={busy} className="sm:col-span-2">غیرفعال‌سازی و خروج از همهٔ نشست‌ها</Button>
          </form>
        </details>
      </section>}
    </main>
  );
}
