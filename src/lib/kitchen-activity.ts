export type CookedRecipeEntry = {
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  cookedAt: string;
  note?: string;
  photoUrl?: string;
  cloudId?: string;
};

export type RecentToolEntry = {
  slug: string;
  usedAt: string;
  useCount: number;
};

export type RecentReadEntry = {
  kind: "recipe" | "article";
  slug: string;
  titleFa: string;
  titleEn: string;
  viewedAt: string;
};

export type KitchenActivityState = {
  cookedRecipes: CookedRecipeEntry[];
  recentTools: RecentToolEntry[];
  recentReads: RecentReadEntry[];
};

export type KitchenBadgeId =
  | "first_cook"
  | "five_cooks"
  | "multi_world"
  | "tool_regular"
  | "kitchen_pro"
  | "weekly_streak";

export type KitchenBadge = {
  id: KitchenBadgeId;
  labelFa: string;
  labelEn: string;
  hintFa: string;
  hintEn: string;
  unlocked: boolean;
};

export type KitchenMilestones = {
  totalCooks: number;
  uniqueRecipesCooked: number;
  uniqueWorldsCooked: number;
  totalToolUses: number;
  currentWeekStreak: number;
  cookedThisWeek: number;
  badges: KitchenBadge[];
};

export const KITCHEN_ACTIVITY_STORAGE_KEY = "byte:kitchen-activity:v1";
export const KITCHEN_ACTIVITY_EVENT = "byte:kitchen-activity";

const COOK_DEDUPE_WINDOW_MS = 5 * 60_000;
const MAX_COOK_ENTRIES = 50;
const MAX_RECENT_ITEMS = 15;
const MAX_NOTE_LENGTH = 240;

export const EMPTY_KITCHEN_ACTIVITY: KitchenActivityState = {
  cookedRecipes: [],
  recentTools: [],
  recentReads: [],
};

export function recordCookCompletion(
  state: KitchenActivityState,
  entry: Omit<CookedRecipeEntry, "id" | "cookedAt">,
  nowIso = new Date().toISOString(),
): KitchenActivityState {
  const nowMs = Date.parse(nowIso);
  const existingIdx = state.cookedRecipes.findIndex((item) => {
    if (
      item.recipeSlug !== entry.recipeSlug ||
      item.variationSlug !== entry.variationSlug
    ) {
      return false;
    }
    const prevMs = Date.parse(item.cookedAt);
    return Number.isFinite(nowMs) && Number.isFinite(prevMs) && Math.abs(nowMs - prevMs) < COOK_DEDUPE_WINDOW_MS;
  });

  if (existingIdx !== -1) {
    const updated = state.cookedRecipes.map((item, idx) =>
      idx === existingIdx
        ? {
            ...item,
            ...entry,
            cookedAt: nowIso,
            note: entry.note !== undefined ? entry.note.trim().slice(0, MAX_NOTE_LENGTH) || undefined : item.note,
          }
        : item,
    );
    return { ...state, cookedRecipes: updated };
  }

  const nextEntry: CookedRecipeEntry = {
    ...entry,
    note: entry.note?.trim().slice(0, MAX_NOTE_LENGTH) || undefined,
    id: `${entry.recipeSlug}:${entry.variationSlug}:${Number.isFinite(nowMs) ? nowMs : Date.now()}`,
    cookedAt: nowIso,
  };

  return {
    ...state,
    cookedRecipes: [nextEntry, ...state.cookedRecipes].slice(0, MAX_COOK_ENTRIES),
  };
}

export function updateCookNote(
  state: KitchenActivityState,
  entryId: string,
  note: string,
): KitchenActivityState {
  const trimmed = note.trim().slice(0, MAX_NOTE_LENGTH);
  return {
    ...state,
    cookedRecipes: state.cookedRecipes.map((entry) =>
      entry.id === entryId ? { ...entry, note: trimmed || undefined } : entry,
    ),
  };
}

export function recordToolUse(
  state: KitchenActivityState,
  slug: string,
  nowIso = new Date().toISOString(),
): KitchenActivityState {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return state;

  const existing = state.recentTools.find((item) => item.slug === cleanSlug);
  const updated: RecentToolEntry = existing
    ? { slug: cleanSlug, usedAt: nowIso, useCount: existing.useCount + 1 }
    : { slug: cleanSlug, usedAt: nowIso, useCount: 1 };

  const rest = state.recentTools.filter((item) => item.slug !== cleanSlug);
  return {
    ...state,
    recentTools: [updated, ...rest].slice(0, MAX_RECENT_ITEMS),
  };
}

export function recordContentRead(
  state: KitchenActivityState,
  entry: Omit<RecentReadEntry, "viewedAt">,
  nowIso = new Date().toISOString(),
): KitchenActivityState {
  const cleanSlug = entry.slug.trim();
  if (!cleanSlug) return state;

  const nextEntry: RecentReadEntry = {
    ...entry,
    slug: cleanSlug,
    viewedAt: nowIso,
  };
  const rest = state.recentReads.filter(
    (item) => !(item.kind === entry.kind && item.slug === cleanSlug),
  );
  return {
    ...state,
    recentReads: [nextEntry, ...rest].slice(0, MAX_RECENT_ITEMS),
  };
}

function utcWeekBucket(ms: number): number {
  const dayIndex = Math.floor(ms / 86_400_000);
  // Align buckets cleanly to Monday-start UTC weeks (1970-01-01 was Thursday, +3 shifts Monday to index 0)
  return Math.floor((dayIndex + 3) / 7);
}

export function computeWeeklyStreak(
  cookedRecipes: CookedRecipeEntry[],
  nowMs = Date.now(),
): { currentWeekStreak: number; cookedThisWeek: number } {
  const currentBucket = utcWeekBucket(nowMs);
  const buckets = new Set<number>();
  let cookedThisWeek = 0;
  for (const entry of cookedRecipes) {
    const ms = Date.parse(entry.cookedAt);
    if (!Number.isFinite(ms)) continue;
    const b = utcWeekBucket(ms);
    buckets.add(b);
    if (b === currentBucket) cookedThisWeek += 1;
  }

  let cursor = buckets.has(currentBucket)
    ? currentBucket
    : buckets.has(currentBucket - 1)
      ? currentBucket - 1
      : -1;

  if (cursor < 0) return { currentWeekStreak: 0, cookedThisWeek };

  let streak = 0;
  while (buckets.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return { currentWeekStreak: streak, cookedThisWeek };
}

export function computeKitchenMilestones(
  state: KitchenActivityState,
  nowMs = Date.now(),
): KitchenMilestones {
  const totalCooks = state.cookedRecipes.length;
  const uniqueRecipesCooked = new Set(state.cookedRecipes.map((c) => c.recipeSlug)).size;
  const uniqueWorldsCooked = new Set(
    state.cookedRecipes.map((c) => c.vertical).filter((v) => Boolean(v)),
  ).size;
  const totalToolUses = state.recentTools.reduce((sum, item) => sum + item.useCount, 0);
  const { currentWeekStreak, cookedThisWeek } = computeWeeklyStreak(state.cookedRecipes, nowMs);

  const badges: KitchenBadge[] = [
    {
      id: "first_cook",
      labelFa: "اولین پخت",
      labelEn: "First Cook",
      hintFa: "یک دستور را در حالت اجرا به پایان برسانید",
      hintEn: "Finish 1 recipe in Cook Mode",
      unlocked: totalCooks >= 1,
    },
    {
      id: "five_cooks",
      labelFa: "۵ پخت موفق",
      labelEn: "5 Completed Cooks",
      hintFa: "پنج نوبت پخت را تکمیل کنید",
      hintEn: "Complete 5 guided cooks",
      unlocked: totalCooks >= 5,
    },
    {
      id: "multi_world",
      labelFa: "کاشف دنیاها",
      labelEn: "World Explorer",
      hintFa: "از حداقل ۲ دنیای مختلف آشپزی یا نانوایی بپزید",
      hintEn: "Cook from at least 2 BYTE worlds",
      unlocked: uniqueWorldsCooked >= 2,
    },
    {
      id: "tool_regular",
      labelFa: "کاربر ابزارها",
      labelEn: "Lab Regular",
      hintFa: "حداقل ۳ بار از ماشین‌حساب‌های بایت استفاده کنید",
      hintEn: "Use BYTE calculators at least 3 times",
      unlocked: totalToolUses >= 3,
    },
    {
      id: "kitchen_pro",
      labelFa: "آشپز حرفه‌ای",
      labelEn: "Kitchen Pro",
      hintFa: "۱۰ دستور یکتا را کامل اجرا کنید",
      hintEn: "Complete 10 unique recipes",
      unlocked: uniqueRecipesCooked >= 10,
    },
    {
      id: "weekly_streak",
      labelFa: "استریک هفتگی",
      labelEn: "Weekly Streak",
      hintFa: "حداقل ۲ هفته پیاپی آشپزی یا نانوایی ثبت کنید",
      hintEn: "Log completed cooks in 2 consecutive weeks",
      unlocked: currentWeekStreak >= 2,
    },
  ];

  return {
    totalCooks,
    uniqueRecipesCooked,
    uniqueWorldsCooked,
    totalToolUses,
    currentWeekStreak,
    cookedThisWeek,
    badges,
  };
}

function sanitizeParsedState(raw: unknown): KitchenActivityState {
  if (!raw || typeof raw !== "object") return EMPTY_KITCHEN_ACTIVITY;
  const obj = raw as Record<string, unknown>;
  const cookedRecipes = Array.isArray(obj.cookedRecipes)
    ? obj.cookedRecipes.filter(
        (c): c is CookedRecipeEntry =>
          Boolean(c && typeof c === "object" && typeof (c as CookedRecipeEntry).id === "string" && typeof (c as CookedRecipeEntry).recipeSlug === "string"),
      )
    : [];
  const recentTools = Array.isArray(obj.recentTools)
    ? obj.recentTools.filter(
        (t): t is RecentToolEntry =>
          Boolean(t && typeof t === "object" && typeof (t as RecentToolEntry).slug === "string" && typeof (t as RecentToolEntry).useCount === "number"),
      )
    : [];
  const recentReads = Array.isArray(obj.recentReads)
    ? obj.recentReads.filter(
        (r): r is RecentReadEntry =>
          Boolean(r && typeof r === "object" && typeof (r as RecentReadEntry).slug === "string" && ((r as RecentReadEntry).kind === "recipe" || (r as RecentReadEntry).kind === "article")),
      )
    : [];
  return { cookedRecipes, recentTools, recentReads };
}

export function loadKitchenActivity(): KitchenActivityState {
  if (typeof window === "undefined") return EMPTY_KITCHEN_ACTIVITY;
  try {
    const raw = window.localStorage.getItem(KITCHEN_ACTIVITY_STORAGE_KEY);
    if (!raw) return EMPTY_KITCHEN_ACTIVITY;
    return sanitizeParsedState(JSON.parse(raw));
  } catch {
    return EMPTY_KITCHEN_ACTIVITY;
  }
}

export function saveKitchenActivity(state: KitchenActivityState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KITCHEN_ACTIVITY_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(KITCHEN_ACTIVITY_EVENT));
  } catch {
    /* ignore quota/private mode errors */
  }
}

export function logCookCompletion(
  entry: Omit<CookedRecipeEntry, "id" | "cookedAt">,
  opts?: { skipCloudSync?: boolean },
): CookedRecipeEntry {
  const next = recordCookCompletion(loadKitchenActivity(), entry);
  saveKitchenActivity(next);
  const logged = next.cookedRecipes[0];
  if (!opts?.skipCloudSync) {
    void pushCookEntryToCloud(logged);
  }
  return logged;
}

export function saveCookNote(entryId: string, note: string): void {
  const current = loadKitchenActivity();
  const target = current.cookedRecipes.find((item) => item.id === entryId);
  const next = updateCookNote(current, entryId, note);
  saveKitchenActivity(next);
  const cloudId = target?.cloudId;
  if (cloudId && typeof window !== "undefined" && typeof fetch === "function") {
    const trimmed = note.trim().slice(0, MAX_NOTE_LENGTH);
    void fetch("/api/me/cook-log", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cloudId, note: trimmed || null }),
    }).catch(() => {});
  }
}

type CloudCookLogDto = {
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn?: string;
  variationFa?: string;
  variationEn?: string;
  vertical?: string;
  note?: string | null;
  photoUrl?: string | null;
  cookedAt: string;
};

async function pushCookEntryToCloud(entry: CookedRecipeEntry): Promise<void> {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  try {
    const res = await fetch("/api/me/cook-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipeSlug: entry.recipeSlug,
        variationSlug: entry.variationSlug,
        titleFa: entry.titleFa,
        titleEn: entry.titleEn,
        variationFa: entry.variationFa,
        variationEn: entry.variationEn,
        vertical: entry.vertical,
        note: entry.note,
        photoUrl: entry.photoUrl,
        cookedAt: entry.cookedAt,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { entry?: CloudCookLogDto };
    if (!data.entry?.id) return;
    const latest = loadKitchenActivity();
    const updated = {
      ...latest,
      cookedRecipes: latest.cookedRecipes.map((item) =>
        item.id === entry.id ? { ...item, cloudId: data.entry!.id } : item,
      ),
    };
    saveKitchenActivity(updated);
  } catch {
    /* ignore offline / anonymous 401 errors */
  }
}

export function mergeCloudCookLogs(
  local: CookedRecipeEntry[],
  cloud: CloudCookLogDto[],
): CookedRecipeEntry[] {
  const merged: CookedRecipeEntry[] = cloud.map((row) => ({
    id: row.id,
    cloudId: row.id,
    recipeSlug: row.recipeSlug,
    variationSlug: row.variationSlug,
    titleFa: row.titleFa,
    titleEn: row.titleEn ?? "",
    variationFa: row.variationFa ?? "",
    variationEn: row.variationEn ?? "",
    vertical: row.vertical ?? "cooking",
    cookedAt: row.cookedAt,
    note: row.note ?? undefined,
    photoUrl: row.photoUrl ?? undefined,
  }));

  for (const item of local) {
    const itemMs = Date.parse(item.cookedAt);
    const exists = merged.some((existing) => {
      if (item.cloudId && existing.cloudId === item.cloudId) return true;
      if (existing.recipeSlug !== item.recipeSlug || existing.variationSlug !== item.variationSlug) {
        return false;
      }
      const existingMs = Date.parse(existing.cookedAt);
      return Number.isFinite(itemMs) && Number.isFinite(existingMs) && Math.abs(itemMs - existingMs) < COOK_DEDUPE_WINDOW_MS;
    });
    if (!exists) {
      merged.push(item);
    }
  }

  return merged
    .sort((a, b) => (Date.parse(b.cookedAt) || 0) - (Date.parse(a.cookedAt) || 0))
    .slice(0, MAX_COOK_ENTRIES);
}

let cloudSyncPromise: Promise<void> | null = null;
let cloudSyncedOnce = false;

/** Reset once-per-session cloud sync guard (test helper). */
export function resetKitchenCloudSyncForTests(): void {
  cloudSyncPromise = null;
  cloudSyncedOnce = false;
}

/**
 * Merge cloud `/api/me/cook-log` entries with localStorage and upload unsynced
 * local entries once per browser session, dispatching `KITCHEN_ACTIVITY_EVENT`.
 * Silently no-ops when anonymous (401) or offline.
 */
export async function syncKitchenActivityWithCloud(): Promise<void> {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  if (cloudSyncedOnce) return;
  if (cloudSyncPromise) return cloudSyncPromise;

  cloudSyncPromise = (async () => {
    try {
      const localState = loadKitchenActivity();
      const unsyncedLocal = localState.cookedRecipes.filter((item) => !item.cloudId);
      const res = unsyncedLocal.length > 0
        ? await fetch("/api/me/cook-log", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              entries: unsyncedLocal.slice(0, MAX_COOK_ENTRIES).map((item) => ({
                recipeSlug: item.recipeSlug,
                variationSlug: item.variationSlug,
                titleFa: item.titleFa,
                titleEn: item.titleEn,
                variationFa: item.variationFa,
                variationEn: item.variationEn,
                vertical: item.vertical,
                note: item.note,
                photoUrl: item.photoUrl,
                cookedAt: item.cookedAt,
              })),
            }),
          })
        : await fetch("/api/me/cook-log", { cache: "no-store" });

      if (!res.ok) return;
      const payload = (await res.json()) as { logs?: CloudCookLogDto[] };
      if (!Array.isArray(payload.logs)) return;

      const latest = loadKitchenActivity();
      const merged = mergeCloudCookLogs(latest.cookedRecipes, payload.logs);
      saveKitchenActivity({ ...latest, cookedRecipes: merged });
      cloudSyncedOnce = true;
    } catch {
      /* ignore offline / anonymous errors */
    } finally {
      cloudSyncPromise = null;
    }
  })();

  return cloudSyncPromise;
}

export function logToolUse(slug: string): void {
  const next = recordToolUse(loadKitchenActivity(), slug);
  saveKitchenActivity(next);
}

export function logContentRead(entry: Omit<RecentReadEntry, "viewedAt">): void {
  const next = recordContentRead(loadKitchenActivity(), entry);
  saveKitchenActivity(next);
}

export function clearKitchenActivity(): void {
  saveKitchenActivity(EMPTY_KITCHEN_ACTIVITY);
}
