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
    borderRadius: 12, border: "2px solid var(--error-border)", padding: "0 18px",
    font: "700 14px system-ui, sans-serif", color: "var(--error-ink)",
    textDecoration: "none", boxShadow: "0 2px 6px var(--error-shadow)", cursor: "pointer",
  };

  return (
    <html lang="fa" dir="rtl">
      <head>
        <title>BYTE · خطای برنامه</title>
        <style>{`:root{color-scheme:light;--error-page:#ffffff;--error-surface:#ffffff;--error-border:#7c614c;--error-ink:#2d2219;--error-muted:#6d5e4f;--error-mustard:#ffb800;--error-brand:#e83e1b;--error-brand-text:#ffffff;--error-shadow:rgba(45,34,25,0.08)} :root[data-theme="dark"]{color-scheme:dark;--error-page:#1d1713;--error-surface:#28211b;--error-border:#5d4d3e;--error-ink:#f7f0e6;--error-muted:#c6b8a6;--error-mustard:#f0b930;--error-brand:#f0613e;--error-brand-text:#ffffff;--error-shadow:rgba(0,0,0,0.35)} *{box-sizing:border-box} a:focus-visible,button:focus-visible{outline:3px solid var(--error-mustard);outline-offset:3px}`}</style>
      </head>
      <body style={{ margin: 0, minHeight: "100vh", background: "var(--error-page)", color: "var(--error-ink)", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24 }}>
          <section role="alert" aria-live="assertive" style={{ width: "min(100%, 600px)", boxSizing: "border-box", borderRadius: 12, border: "2px solid var(--error-border)", borderInlineStart: "5px solid var(--error-brand)", background: "var(--error-surface)", padding: "clamp(24px, 5vw, 40px)", boxShadow: "0 4px 16px var(--error-shadow)" }}>
            <span dir="ltr" style={{ display: "inline-block", borderRadius: 10, border: "2px solid var(--error-border)", background: "var(--error-mustard)", padding: "4px 10px", color: "#2d2219", fontFamily: "monospace", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>BYTE · ERROR</span>
            <h1 style={{ margin: "16px 0 0", fontSize: "clamp(24px, 5vw, 32px)", fontWeight: 800 }}>صفحه موقتاً در دسترس نیست</h1>
            <p style={{ color: "var(--error-muted)", lineHeight: 1.8 }}>یک خطای پیش‌بینی‌نشده رخ داد. دوباره تلاش کنید یا مسیر دیگری را ادامه دهید.</p>
            <p dir="ltr" style={{ marginTop: 18, color: "var(--error-muted)", fontSize: 14 }}>This page is temporarily unavailable. Try again or continue elsewhere.</p>
            {digest && (
              <p dir="ltr" style={{ marginTop: 12, color: "var(--error-muted)", fontFamily: "monospace", fontSize: 12 }}>
                REF · {digest}
              </p>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              <button type="button" onClick={retry} style={{ ...button, background: "var(--error-brand)", color: "var(--error-brand-text)" }}>تلاش دوباره · Retry</button>
              <Link href="/search" style={{ ...button, background: "var(--error-surface)" }}>جست‌وجو · Search</Link>
              <Link href="/" style={{ ...button, background: "var(--error-surface)" }}>خانه · Home</Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
