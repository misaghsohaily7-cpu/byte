/**
 * save-status-indicator.test.tsx — Rail E6 (SSR): the five states' labels,
 * a11y live region, the idle timestamp, and the error retry affordance.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SaveStatusIndicator } from "./save-status-indicator";

/** React SSR splits dynamic/text children with <!-- --> comments. */
const text = (html: string) => html.replace(/<!-- -->/g, "");

describe("Rail E6 — SaveStatusIndicator (SSR)", () => {
  it("9. idle renders “All saved” + the clock", () => {
    const html = text(
      renderToString(
        <SaveStatusIndicator status="idle" lastSavedAt={new Date(2026, 0, 1, 14, 3).getTime()} />,
      ),
    );
    expect(html).toContain("All saved");
    expect(html).toContain("14:03");
  });

  it("10. dirty renders “Unsaved changes” with the warning tone", () => {
    const html = renderToString(<SaveStatusIndicator status="dirty" />);
    expect(html).toContain("Unsaved changes");
    expect(html).toContain("border-mustard");
  });

  it("11. saving renders “Saving…” with the spinner animation", () => {
    const html = text(renderToString(<SaveStatusIndicator status="saving" />));
    expect(html).toContain("Saving…");
    expect(html).toContain("animate-spin");
  });

  it("12. saved renders “Saved ✓” with the success tone", () => {
    const html = text(renderToString(<SaveStatusIndicator status="saved" />));
    expect(html).toContain("Saved ✓");
    expect(html).toContain("text-leaf-deep");
  });

  it("13. error renders “Save failed” with the message as a title + retry", () => {
    const html = renderToString(
      <SaveStatusIndicator status="error" error="http-500" onRetry={() => {}} />,
    );
    expect(html).toContain("Save failed");
    expect(html).toContain('title="http-500"');
    expect(html).toContain("retry");
    expect(html).toContain("<button");
  });

  it("14. every state exposes an aria-live polite status region", () => {
    for (const status of ["idle", "dirty", "saving", "saved", "error"] as const) {
      const html = renderToString(<SaveStatusIndicator status={status} />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-live="polite"');
    }
  });
});
