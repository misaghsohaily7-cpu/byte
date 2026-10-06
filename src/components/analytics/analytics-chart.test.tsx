/**
 * analytics-chart.test.tsx (I4) — SSR contract for the pure-SVG chart.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AnalyticsChart } from "./analytics-chart";

const data = Array.from({ length: 30 }, (_, i) => ({
  date: `2026-03-${String(i + 1).padStart(2, "0")}`,
  views: i === 5 ? 0 : i * 3,
}));

describe("I4 — AnalyticsChart (SSR)", () => {
  it("21. renders an SVG line with one point per day", () => {
    const html = renderToString(<AnalyticsChart data={data} />);
    expect(html).toContain("<svg");
    expect(html).toContain("<polyline");
    const polyline = /<polyline points="([^"]+)"/.exec(html);
    expect(polyline).not.toBeNull();
    expect(polyline![1].split(" ")).toHaveLength(30);
  });

  it("is accessible + themed through the vertical variables", () => {
    const html = renderToString(<AnalyticsChart data={data} label="Views" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Views"');
    expect(html).toContain("var(--vertical-primary)");
  });

  it("handles an empty series without crashing", () => {
    const html = renderToString(<AnalyticsChart data={[]} />);
    expect(html).toContain("<svg");
    expect(html).not.toContain("<polyline");
  });
});
