"use client";

/**
 * T3 — shared print stylesheet for the /tools calculators. Rendered as an
 * SSR-visible <style> tag so the print rules ship in the page source:
 * paper-white background, black text, chrome (header/footer/toggles)
 * hidden, inputs + results kept, cards never split across pages.
 */
export function ToolPrintStyle() {
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `
@media print {
  header, footer, .no-print { display: none !important; }
  .tool-page, .tool-page * {
    background: #ffffff !important;
    color: #000000 !important;
    border-color: #000000 !important;
    box-shadow: none !important;
    text-shadow: none !important;
  }
  .tool-page input, .tool-page select { border: 1px solid #000 !important; }
  .tool-card { page-break-inside: avoid; break-inside: avoid; }
}
`.trim(),
      }}
    />
  );
}
