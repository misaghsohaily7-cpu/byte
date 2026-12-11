"use client";

import Link from "next/link";
import { useEffect } from "react";
import { extractClientError, reportClientError } from "@/lib/client-error-report";

/** Standalone fallback for failures above the public route-group boundary. */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { digest } = extractClientError(error);

  useEffect(() => {
    reportClientError(error, { surface: "global" });
  }, [error]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("byte-theme");
      const dark = saved === "dark" || (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    } catch {
      // Keep the readable light fallback when storage is unavailable.
    }
  }, []);
  const button: React.CSSProperties = {
    display: "inline-flex", minHeight: 44, alignItems: "center", justifyContent: "center",
    border: "2px solid var(--error-ink)", padding: "0 16px", font: "700 14px system-ui, sans-serif",
    color: "var(--error-ink)", textDecoration: "none", boxShadow: "4px 4px 0 var(--error-ink)", cursor: "pointer",
  };

  return (
    <html lang="fa" dir="rtl">
      <head>
        <title>BYTE · خطای برنامه</title>
        <style>{`:root{color-scheme:light;--error-page:#f6f0e1;--error-surface:#fffdf7;--error-ink:#241d14;--error-muted:#655b4e;--error-mustard:#f4b72b;--error-red:#bd3321} :root[data-theme="dark"]{color-scheme:dark;--error-page:#25221d;--error-surface:#332f28;--error-ink:#f7f0df;--error-muted:#d0c5b0;--error-mustard:#e0ac32;--error-red:#e27759} *{box-sizing:border-box} a:focus-visible,button:focus-visible{outline:3px solid var(--error-mustard);outline-offset:3px}`}</style>
      </head>
      <body style={{ margin: 0, minHeight: "100vh", background: "var(--error-page)", color: "var(--error-ink)", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24 }}>
          <section role="alert" aria-live="assertive" style={{ width: "min(100%, 640px)", boxSizing: "border-box", border: "2px solid var(--error-ink)", borderInlineEnd: "6px solid var(--error-red)", background: "var(--error-surface)", padding: "clamp(24px, 5vw, 40px)", boxShadow: "6px 6px 0 var(--error-ink)" }}>
            <p dir="ltr" style={{ margin: 0, color: "var(--error-red)", fontFamily: "monospace", fontWeight: 700, letterSpacing: ".16em" }}>BYTE · ERROR</p>
            <h1 style={{ margin: "14px 0 0", fontSize: "clamp(24px, 5vw, 34px)" }}>صفحه موقتاً در دسترس نیست</h1>
            <p style={{ color: "var(--error-muted)", lineHeight: 1.8 }}>یک خطای پیش‌بینی‌نشده رخ داد. دوباره تلاش کنید یا مسیر دیگری را ادامه دهید.</p>
            <p dir="ltr" style={{ marginTop: 18, color: "var(--error-muted)", fontSize: 14 }}>This page is temporarily unavailable. Try again or continue elsewhere.</p>
            {digest && (
              <p dir="ltr" style={{ marginTop: 12, color: "var(--error-muted)", fontFamily: "monospace", fontSize: 12 }}>
                REF · {digest}
              </p>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              <button type="button" onClick={retry} style={{ ...button, background: "var(--error-mustard)" }}>تلاش دوباره · Retry</button>
              <Link href="/search" style={{ ...button, background: "var(--error-surface)" }}>جست‌وجو · Search</Link>
              <Link href="/" style={{ ...button, background: "var(--error-surface)" }}>خانه · Home</Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
