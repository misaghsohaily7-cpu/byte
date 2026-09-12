/**
 * BYTE WORDMARK — "BYTE" + the brand-red dot GLUED to the E (zero gap:
 * the dot is the final letterform's period, not trailing decoration).
 *
 * LOCKS (D1 brand micro):
 *  - the dot is BRAND RED (#e8432d) in BOTH themes — identity, not
 *    palette, so it never follows --color-* flips;
 *  - clear space = one dot-height of side padding (em-based, follows the
 *    font size — consumers set size via className text-* utilities);
 *  - minimum size 20px — the `size` prop is the LOGICAL px height used
 *    for that threshold: under 20 the wordmark collapses to the dot
 *    mark alone (favicon-scale legibility rule);
 *  - the blinking cursor belongs ONLY to the footer lock (`cursor`),
 *    header and print stay static;
 *  - dir="ltr" always (Latin wordmark).
 */

export interface ByteWordmarkProps {
  /** logical font-size in px — decides the <20px mark-only collapse */
  size?: number;
  /** type classes (font-display, text-*, font-bold, color of WORD part) */
  className?: string;
  /** blinking caret AFTER the dot — footer lock only */
  cursor?: boolean;
}

export function ByteWordmark({ size = 24, className = "font-display text-xl font-bold", cursor = false }: ByteWordmarkProps) {
  const markOnly = size < 20;
  const dot = (
    <span
      aria-hidden
      className="inline-block self-center bg-[#e8432d]"
      style={{ width: "0.24em", height: "0.24em", marginInlineStart: markOnly ? 0 : "0.06em" }}
    />
  );

  if (markOnly) {
    return (
      <span dir="ltr" role="img" aria-label="BYTE" className={`inline-flex leading-none ${className}`}>
        {dot}
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className={`inline-flex items-baseline leading-none tracking-tight ${className}`}
      /* clear space = dot height split per side (0.24em square → 0.12em) */
      style={{ paddingInline: "0.12em" }}
    >
      BYTE
      {dot}
      {cursor && (
        <span
          aria-hidden
          className="animate-blink inline-block self-center bg-current"
          style={{ width: "0.14em", height: "0.52em", marginInlineStart: "0.14em" }}
        />
      )}
    </span>
  );
}
