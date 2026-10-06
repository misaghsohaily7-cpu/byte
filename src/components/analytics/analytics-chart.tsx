"use client";

import { cn } from "@/lib/utils";

/**
 * AnalyticsChart (I4) — a PURE-SVG line chart (no chart library, no runtime
 * deps). Zero-filled daily series in, a responsive area+line out. Themed
 * through the vertical variables so it adopts the creator's color.
 */
export function AnalyticsChart({
  data,
  className,
  label,
}: {
  data: { date: string; views: number }[];
  className?: string;
  label?: string;
}) {
  const W = 300;
  const H = 80;
  const padY = 6;

  const max = Math.max(1, ...data.map((d) => d.views));
  const denom = Math.max(1, data.length - 1);

  const points = data.map((d, i) => {
    const x = (i / denom) * W;
    const y = H - padY - (d.views / max) * (H - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = points.join(" ");
  const area = points.length ? `0,${H} ${line} ${W},${H}` : "";

  return (
    <div className={cn("w-full", className)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label ?? `Views over the last ${data.length} days`}
        className="h-32 w-full"
      >
        {area && <polygon points={area} className="fill-[var(--vertical-muted)]" />}
        {line && (
          <polyline
            points={line}
            fill="none"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            className="stroke-[var(--vertical-primary)]"
          />
        )}
      </svg>
      {data.length > 0 && (
        <div className="mt-1 flex justify-between font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          <span>{data[0]?.date.slice(5)}</span>
          <span>{data[data.length - 1]?.date.slice(5)}</span>
        </div>
      )}
    </div>
  );
}
