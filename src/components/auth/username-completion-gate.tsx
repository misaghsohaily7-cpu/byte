"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

/** Keeps Google-authenticated accounts without a public handle in onboarding. */
export function UsernameCompletionGate({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const required = status === "authenticated" && session.user.usernameRequired;
  const completing = pathname === "/account/complete-username";
  const requiresIdentity = ["/me", "/admin", "/partner", "/payments", "/auth/partner-redirect"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const gated = required && requiresIdentity && !completing;

  useEffect(() => {
    if (!gated) return;
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/account/complete-username?next=${encodeURIComponent(next)}`);
  }, [gated, pathname, router]);

  if (gated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cream px-4" aria-live="polite">
        <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
          BYTE.ID · {"\u2026"}
        </p>
      </main>
    );
  }

  return children;
}
