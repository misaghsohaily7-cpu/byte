import type { SeasonalThemeId } from "@/lib/seasonal-themes";

type MotifProps = {
  theme: Exclude<SeasonalThemeId, "none">;
  className?: string;
};

/** Crisp animated vector emblem rendered inside the pointer-following loading cursor. */
export function SeasonalCursorGlyph({ theme, className }: MotifProps) {
  if (theme === "valentine") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 21.2 10.55 19.9C5.4 15.2 2 12.1 2 8.3A5.3 5.3 0 0 1 7.3 3c1.85 0 3.63.88 4.7 2.27A6.17 6.17 0 0 1 16.7 3 5.3 5.3 0 0 1 22 8.3c0 3.8-3.4 6.9-8.55 11.6L12 21.2Z"
          fill="#e12d5b"
          stroke="#211a12"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M7.5 6.8c-.9.35-1.55 1.15-1.7 2.1"
          fill="none"
          stroke="#ffd1dc"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M18.6 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="#f7b9cf" />
      </svg>
    );
  }

  if (theme === "christmas") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <g stroke="#1b6b46" strokeWidth="2.1" strokeLinecap="round" fill="none">
          <line x1="12" y1="2" x2="12" y2="22" />
          <line x1="3.34" y1="7" x2="20.66" y2="17" />
          <line x1="20.66" y1="7" x2="3.34" y2="17" />
          <path d="M9.5 4.8 12 7l2.5-2.2M9.5 19.2 12 17l2.5 2.2" />
          <path d="M5.4 10.6 7.8 9.6 7 7M17 17l-.8-2.6 2.4-1" />
          <path d="M18.6 10.6 16.2 9.6 17 7M7 17l.8-2.6-2.4-1" />
        </g>
        <circle cx="12" cy="12" r="2.2" fill="#c6372c" stroke="#211a12" strokeWidth="1.2" />
      </svg>
    );
  }

  if (theme === "nowruz") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <g stroke="#211a12" strokeWidth="1.15" fill="#f8a5c2">
          <circle cx="12" cy="5.6" r="3.4" />
          <circle cx="18.1" cy="10" r="3.4" />
          <circle cx="15.8" cy="17.1" r="3.4" />
          <circle cx="8.2" cy="17.1" r="3.4" />
          <circle cx="5.9" cy="10" r="3.4" />
        </g>
        <circle cx="12" cy="12" r="3.5" fill="#f2b72e" stroke="#211a12" strokeWidth="1.2" />
      </svg>
    );
  }

  if (theme === "yalda") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M9 4.5 10.4 2.5 12 4l1.6-1.5L15 4.5v2.1a7.4 7.4 0 1 1-6 0V4.5Z"
          fill="#c4223a"
          stroke="#211a12"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="9.8" cy="12.6" r="1.35" fill="#ffb8c6" />
        <circle cx="14.2" cy="13.4" r="1.45" fill="#ffb8c6" />
        <circle cx="11.6" cy="16.4" r="1.2" fill="#f2b72e" />
      </svg>
    );
  }

  // ramadan
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M15.8 3.6a8.6 8.6 0 1 0 5.4 13.7A7.2 7.2 0 0 1 15.8 3.6Z"
        fill="#dfa62a"
        stroke="#211a12"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 6.2 18.4 8.3l2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z"
        fill="#f7e29c"
        stroke="#211a12"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Multi-variant vector particles with crisp neobrutalist edges for high legibility. */
export function SeasonalParticleSvg({
  theme,
  variant,
  className,
}: MotifProps & { variant: 0 | 1 | 2 }) {
  if (theme === "valentine") {
    if (variant === 0) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 20.6 10.6 19.3C5.6 14.8 2.4 11.9 2.4 8.2A4.9 4.9 0 0 1 7.3 3.3c1.8 0 3.5.9 4.7 2.2A5.9 5.9 0 0 1 16.7 3.3a4.9 4.9 0 0 1 4.9 4.9c0 3.7-3.2 6.6-8.2 11.1L12 20.6Z"
            fill="#d92b58"
            stroke="#211a12"
            strokeWidth="1.5"
          />
          <path d="M7.3 6.8c-.8.3-1.4 1-1.5 1.8" stroke="#ffd8e3" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );
    }
    if (variant === 1) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 19.6 10.8 18.5C6.5 14.6 3.7 12.1 3.7 8.8a4.2 4.2 0 0 1 4.2-4.2c1.5 0 3 .75 4.1 1.9a5.1 5.1 0 0 1 4.1-1.9 4.2 4.2 0 0 1 4.2 4.2c0 3.3-2.8 5.8-7.1 9.7L12 19.6Z"
            fill="#f47299"
            stroke="#211a12"
            strokeWidth="1.4"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 2.2 14.4 9.6 21.8 12 14.4 14.4 12 21.8 9.6 14.4 2.2 12 9.6 9.6Z"
          fill="#f2b72e"
          stroke="#211a12"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (theme === "christmas") {
    if (variant === 0) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g stroke="#2a7f9e" strokeWidth="2.2" strokeLinecap="round" fill="none">
            <line x1="12" y1="2.5" x2="12" y2="21.5" />
            <line x1="3.8" y1="7.2" x2="20.2" y2="16.8" />
            <line x1="20.2" y1="7.2" x2="3.8" y2="16.8" />
            <path d="M9.6 5.2 12 7.3 14.4 5.2M9.6 18.8 12 16.7 14.4 18.8" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#ffffff" stroke="#1b6b46" strokeWidth="1.5" />
        </svg>
      );
    }
    if (variant === 1) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2.5 14.2 9.2 21.2 9.2 15.5 13.3 17.7 20.1 12 15.9 6.3 20.1 8.5 13.3 2.8 9.2 9.8 9.2Z"
            fill="#f2b72e"
            stroke="#211a12"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M4 12c3.5-4.5 8.5-4.5 11.5 0-3 4.5-8 4.5-11.5 0Z" fill="#1b6b46" stroke="#211a12" strokeWidth="1.3" />
        <circle cx="16.2" cy="10.2" r="3" fill="#c6372c" stroke="#211a12" strokeWidth="1.3" />
        <circle cx="17.5" cy="15.2" r="2.7" fill="#e8432d" stroke="#211a12" strokeWidth="1.3" />
      </svg>
    );
  }

  if (theme === "nowruz") {
    if (variant === 0) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g stroke="#211a12" strokeWidth="1.2" fill="#f9a8c9">
            <circle cx="12" cy="5.8" r="3.2" />
            <circle cx="17.9" cy="10.1" r="3.2" />
            <circle cx="15.6" cy="17" r="3.2" />
            <circle cx="8.4" cy="17" r="3.2" />
            <circle cx="6.1" cy="10.1" r="3.2" />
          </g>
          <circle cx="12" cy="12" r="3.1" fill="#f2b72e" stroke="#211a12" strokeWidth="1.2" />
        </svg>
      );
    }
    if (variant === 1) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14Z"
            fill="#28a06e"
            stroke="#211a12"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M6.5 17.5 15 9" stroke="#d9f7e8" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 2.6 14.3 9.7 21.4 12 14.3 14.3 12 21.4 9.7 14.3 2.6 12 9.7 9.7Z"
          fill="#f2b72e"
          stroke="#211a12"
          strokeWidth="1.3"
        />
      </svg>
    );
  }

  if (theme === "yalda") {
    if (variant === 0) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 3.2c3.8 3.9 6 7.5 6 10.7a6 6 0 1 1-12 0c0-3.2 2.2-6.8 6-10.7Z"
            fill="#c6263f"
            stroke="#211a12"
            strokeWidth="1.5"
          />
          <path d="M9.6 12.2a2.5 2.5 0 0 1 1.6-2.4" stroke="#ffd2da" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );
    }
    if (variant === 1) {
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M3.5 9.5a10.2 10.2 0 0 0 17 0L12 18.8Z"
            fill="#e33853"
            stroke="#1b6b46"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="10.5" cy="12.2" r="0.95" fill="#211a12" />
          <circle cx="13.8" cy="12" r="0.95" fill="#211a12" />
          <circle cx="12.1" cy="14.6" r="0.95" fill="#211a12" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 2.4 14.3 9.7 21.6 12 14.3 14.3 12 21.6 9.7 14.3 2.4 12 9.7 9.7Z"
          fill="#f0a92d"
          stroke="#211a12"
          strokeWidth="1.3"
        />
      </svg>
    );
  }

  // ramadan
  if (variant === 0) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M15.6 3.8a8.4 8.4 0 1 0 5.1 13.4A7 7 0 0 1 15.6 3.8Z"
          fill="#dfa62a"
          stroke="#211a12"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (variant === 1) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="5.5"
          y="5.5"
          width="13"
          height="13"
          fill="#f4c552"
          stroke="#211a12"
          strokeWidth="1.4"
        />
        <rect
          x="5.5"
          y="5.5"
          width="13"
          height="13"
          transform="rotate(45 12 12)"
          fill="#2d718f"
          stroke="#211a12"
          strokeWidth="1.3"
        />
        <circle cx="12" cy="12" r="2.3" fill="#fff2ba" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.6 14.2 9.8 21.4 12 14.2 14.2 12 21.4 9.8 14.2 2.6 12 9.8 9.8Z"
        fill="#f7dc88"
        stroke="#211a12"
        strokeWidth="1.2"
      />
    </svg>
  );
}
