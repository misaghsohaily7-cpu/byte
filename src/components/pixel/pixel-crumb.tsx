/** The shared BYTE mascot, used throughout the site and its empty states. */
interface PixelCrumbProps {
  size?: number;
  className?: string;
  title?: string;
  variant?: "slice" | "chef" | "asleep" | "awake";
  decorative?: boolean;
}

export function PixelCrumb({
  size = 96,
  className,
  title = "CRUMB",
  variant = "slice",
  decorative = false,
}: PixelCrumbProps) {
  return (
    // The optimized local image preserves the approved mascot and transparency.
    <img
      src="/img/crumb-mascot.webp"
      width={size}
      height={size}
      alt={decorative ? "" : title}
      aria-hidden={decorative || undefined}
      draggable={false}
      data-crumb-variant={variant}
      className={className}
      style={{ objectFit: "contain" }}
    />
  );
}
