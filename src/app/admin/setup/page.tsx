import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { countAdmins } from "@/lib/repositories/users";
import { AdminSetupForm } from "./admin-setup-form";

/**
 * /admin/setup — first-run bootstrap page (R4a).
 *
 * Server-side lock: if ANY admin exists the form is never rendered —
 * only a locked notice. The POST endpoint re-validates the same two
 * gates (token + zero-admins) — the page render is convenience, the
 * API is the boundary.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — First-run setup",
  robots: { index: false, follow: false },
};

export default async function AdminSetupPage() {
  const admins = await countAdmins();
  if (admins > 0) {
    return (
      <div
        dir="ltr"
        data-theme="light"
        className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-grotesk),sans-serif]"
      >
        <div className="w-full max-w-sm border-2 border-ink bg-surface p-6 shadow-hard">
          <div className="mb-3 flex items-center gap-2">
            <Lock className="h-5 w-5 text-ink-soft" aria-hidden />
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest">
              Setup locked
            </h1>
          </div>
          <p className="mb-4 font-mono text-xs leading-relaxed text-ink-soft">
            An admin already exists — the one-shot bootstrap is closed.
            New staff accounts are created from the panel: /admin/users.
          </p>
          <Link
            href="/admin/login"
            className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            Sign in →
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div data-theme="light">
      <AdminSetupForm />
    </div>
  );
}
