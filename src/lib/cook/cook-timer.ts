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
  /** wall-clock deadline used to avoid drift while the tab is throttled */
  deadlineAt?: number;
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
  | { type: "start"; id: string; at?: number }
  | { type: "pause"; id: string; at?: number }
  | { type: "reset"; id: string }
  | { type: "adjust"; id: string; deltaSeconds: number; at?: number }
  | { type: "tick"; id: string; by?: number; at?: number }
  | { type: "remove"; id: string };

/** Immutable reducer over a list of concurrent timers. */
export function reduceTimers(timers: CookTimer[], action: TimerAction): CookTimer[] {
  return timers.map((t) => {
    if (t.id !== action.id) return t;
    switch (action.type) {
      case "start":
        return isComplete(t) ? t : { ...t, running: true, deadlineAt: (action.at ?? Date.now()) + t.remaining * 1000 };
      case "pause": {
        const now = action.at ?? Date.now();
        const remaining = t.deadlineAt === undefined ? t.remaining : Math.max(0, Math.ceil((t.deadlineAt - now) / 1000));
        return { ...t, remaining, running: false, deadlineAt: undefined };
      }
      case "reset":
        return { ...t, remaining: t.duration, running: false, deadlineAt: undefined };
      case "adjust": {
        const now = action.at ?? Date.now();
        const baseRemaining =
          t.running && t.deadlineAt !== undefined
            ? Math.max(0, Math.ceil((t.deadlineAt - now) / 1000))
            : t.remaining;
        const remaining = Math.max(0, baseRemaining + Math.round(action.deltaSeconds));
        const duration = Math.max(1, Math.max(t.duration, remaining));
        const deadlineAt = t.running && remaining > 0 ? now + remaining * 1000 : undefined;
        return {
          ...t,
          duration,
          remaining,
          running: remaining > 0 ? t.running : false,
          deadlineAt,
        };
      }
      case "tick": {
        const now = action.at ?? Date.now();
        const manualTick = action.at === undefined && action.by !== undefined;
        const remaining = manualTick
          ? Math.max(0, t.remaining - (action.by ?? 1))
          : t.deadlineAt === undefined
            ? Math.max(0, t.remaining - 1)
            : Math.max(0, Math.ceil((t.deadlineAt - now) / 1000));
        const deadlineAt = remaining <= 0
          ? undefined
          : manualTick
            ? now + remaining * 1000
            : t.deadlineAt;
        return { ...t, remaining, running: remaining > 0 ? t.running : false, deadlineAt };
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
