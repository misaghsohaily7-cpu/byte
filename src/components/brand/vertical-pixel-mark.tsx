import { cn } from "@/lib/utils";

const VERTICAL_PIXELS = [
  { id: "cooking", color: "cooking" },
  { id: "health", color: "health" },
  { id: "bakery", color: "mustard" },
  { id: "pastry", color: "brand" },
  { id: "coffee", color: "crust" },
  { id: "drinks", color: "blue" },
] as const;

/** A single pixel mark built from the six colors that identify BYTE's verticals. */
export function VerticalPixelMark({
  size = "small",
  className,
}: {
  size?: "tiny" | "small" | "large";
  className?: string;
}) {
  const cellSize = size === "large" ? "size-3" : size === "tiny" ? "size-1" : "size-2";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 grid-cols-3 grid-rows-2 gap-px border border-border bg-ink p-px align-middle",
        className,
      )}
    >
      {VERTICAL_PIXELS.map(({ id, color }) => (
        <span
          key={id}
          data-vertical={color}
          className={cn(cellSize, "block bg-[var(--vertical-primary)]")}
        />
      ))}
    </span>
  );
}
