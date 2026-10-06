/**
 * cook-timer.ts (CM1) — PURE countdown timers. Multiple concurrent timers
 * (dough resting while sauce sims): each is an independent record; the
 * reducer never touches others. Format is mm:ss / h:mm:ss.
 */

export type CookTimer = {
  id: string;
  label: string;
  /** total duration in seconds (immutable) */
  duration: number;
  /** seconds remaining (0 when done) */
  remaining: number;
  running: boolean;
};

export function createTimer(id: string, label: string, seconds: number): CookTimer {
  const duration = Math.max(0, Math.round(seconds));
  return { id, label, duration, remaining: duration, running: false };
}

/** mm:ss until an hour, then h:mm:ss. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function isComplete(t: CookTimer): boolean {
  return t.remaining <= 0;
}

export type TimerAction =
  | { type: "start"; id: string }
  | { type: "pause"; id: string }
  | { type: "reset"; id: string }
  | { type: "tick"; id: string; by?: number }
  | { type: "remove"; id: string };

/** Immutable reducer over a list of concurrent timers. */
export function reduceTimers(timers: CookTimer[], action: TimerAction): CookTimer[] {
  return timers.map((t) => {
    if (t.id !== action.id) return t;
    switch (action.type) {
      case "start":
        return isComplete(t) ? t : { ...t, running: true };
      case "pause":
        return { ...t, running: false };
      case "reset":
        return { ...t, remaining: t.duration, running: false };
      case "tick": {
        const by = action.by ?? 1;
        const remaining = Math.max(0, t.remaining - by);
        return { ...t, remaining, running: remaining > 0 ? t.running : false };
      }
      case "remove":
        return t;
    }
  }).filter((t) => !(t.id === action.id && action.type === "remove"));
}

/** The sticky-bar should include only timers that were actually started once. */
export function startedTimers(timers: CookTimer[]): CookTimer[] {
  return timers.filter((t) => t.running || t.remaining < t.duration);
}
