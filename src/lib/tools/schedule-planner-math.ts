export type ScheduleStageKind = "prep" | "fermentation" | "cook" | "rest" | "buffer";

export interface RecipeScheduleStage {
  kind: ScheduleStageKind;
  startAtMs: number;
  endAtMs: number;
  durationMin: number;
}

export interface RecipeSchedule {
  startAtMs: number;
  serveAtMs: number;
  totalMin: number;
  stages: RecipeScheduleStage[];
}

export interface RecipeScheduleInput {
  prepMin: number;
  fermentationMin: number;
  cookMin: number;
  restMin: number;
  restPlacement: "before-cook" | "after-cook";
  bufferMin: number;
  serveAtMs: number;
}

/**
 * Builds a simple, sequential plan from the published recipe estimates.
 * This is a planning aid, not a promise of completion time: recipes may have
 * overlapping stages or timing that depends on room temperature and equipment.
 */
export function calculateRecipeSchedule(input: RecipeScheduleInput): RecipeSchedule | null {
  if (!Number.isFinite(input.serveAtMs) || input.serveAtMs <= 0) return null;

  const beforeCook: Array<[ScheduleStageKind, number]> = [
    ["prep", input.prepMin],
    ["fermentation", input.fermentationMin],
  ];
  const entries: Array<[ScheduleStageKind, number]> = input.restPlacement === "before-cook"
    ? [...beforeCook, ["rest", input.restMin], ["cook", input.cookMin], ["buffer", input.bufferMin]]
    : [...beforeCook, ["cook", input.cookMin], ["rest", input.restMin], ["buffer", input.bufferMin]];
  if (entries.some(([, value]) => !Number.isFinite(value) || value < 0)) return null;
  const stages = entries.flatMap(([kind, value]) => {
    const durationMin = Math.round(value);
    return durationMin > 0 ? [{ kind, durationMin }] : [];
  });
  const totalMin = stages.reduce((sum, stage) => sum + stage.durationMin, 0);
  if (totalMin <= 0 || !Number.isSafeInteger(totalMin)) return null;

  let cursor = input.serveAtMs - totalMin * 60_000;
  const scheduledStages = stages.map((stage) => {
    const startAtMs = cursor;
    cursor += stage.durationMin * 60_000;
    return { ...stage, startAtMs, endAtMs: cursor };
  });

  return {
    startAtMs: input.serveAtMs - totalMin * 60_000,
    serveAtMs: input.serveAtMs,
    totalMin,
    stages: scheduledStages,
  };
}
