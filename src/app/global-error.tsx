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
      const scheme = saved === "dark" || saved === "light" ? saved : "light dark";
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.setAttribute("content", scheme);
    } catch {
      // Keep the readable light fallback when storage is unavailable.
    }
  }, []);
  const button: React.CSSProperties = {
    display: "inline-flex", minHeight: 44, alignItems: "center", justifyContent: "center",
    borderRadius: 8, border: "2px solid var(--error-border)", padding: "0 18px",
    font: "700 14px system-ui, sans-serif", color: "var(--error-ink)",
    textDecoration: "none", boxShadow: "2px 2px 0 var(--error-shadow)", cursor: "pointer",
  };

  return (
    <html lang="fa" dir="rtl">
      <head>
        <meta name="color-scheme" content="light dark" />
        <title>BYTE · خطای برنامه</title>
        <style>{`:root{color-scheme:light dark;--error-page:#ffffff;--error-surface:#fff9ef;--error-border:#745640;--error-ink:#261a12;--error-muted:#594638;--error-mustard:#f7b519;--error-brand:#a6330c;--error-brand-text:#fff9ef;--error-shadow:rgba(0,0,0,0.28)} :root[data-theme="light"]{color-scheme:light} :root[data-theme="dark"]{color-scheme:dark;--error-page:#1c1814;--error-surface:#27221c;--error-border:#8d7b69;--error-ink:#f3eadc;--error-muted:#bcb09f;--error-mustard:#f7bf38;--error-brand:#ff8c5a;--error-brand-text:#1a1612;--error-shadow:#0a0807} *{box-sizing:border-box} a:focus-visible,button:focus-visible{outline:3px solid var(--error-mustard);outline-offset:3px}`}</style>
      </head>
      <body style={{ margin: 0, minHeight: "100vh", background: "var(--error-page)", color: "var(--error-ink)", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24 }}>
          <section role="alert" aria-live="assertive" style={{ width: "min(100%, 600px)", boxSizing: "border-box", borderRadius: 8, border: "2px solid var(--error-border)", borderInlineStart: "5px solid var(--error-brand)", background: "var(--error-surface)", padding: "clamp(24px, 5vw, 40px)", boxShadow: "3px 3px 0 var(--error-shadow)" }}>
            <span dir="ltr" style={{ display: "inline-block", borderRadius: 6, border: "2px solid var(--error-border)", background: "var(--error-mustard)", padding: "4px 10px", color: "#241810", fontFamily: "monospace", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>BYTE · ERROR</span>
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
