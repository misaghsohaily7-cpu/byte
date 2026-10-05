/**
 * publish-blockers.ts — the ONE pure Publish-BLOCKERS rule (Rail E1).
 *
 * Ported verbatim from the standalone editor's inline gate
 * (recipe-editor.tsx "publish gate" block) so the unified shell header and
 * the standalone island cannot drift: the labels below are the SAME strings
 * the editor chip already renders.
 *
 * Semantics (all family-level except flour/target/steps, which ride the
 * SELECTED variation — publishing publishes the selected variation's work):
 *   - FA title         — the publish API's FA flight needs it
 *   - EN title         — the EN flight needs it
 *   - flour            — ≥1 formula row that IS flour and carries mass (>0%)
 *   - target           — pieces × weight-or-total fully set (>0 each)
 *   - FA step          — ≥1 step with FA text (the step pipeline's minimum)
 */

export type PublishBlockerCode = "title-fa" | "title-en" | "flour" | "target" | "steps-fa";

export interface PublishBlocker {
  code: PublishBlockerCode;
  /** the exact mono label the editor chip prints */
  label: string;
}

export interface PublishGateVariation {
  formula: ReadonlyArray<{ isFlour?: boolean; bakersPct: number }>;
  targetPieces: number;
  targetWeightPerPieceG: number;
  steps: ReadonlyArray<{ text_fa?: string | null }>;
}

export interface PublishGateInput {
  titleFa: string;
  titleEn: string;
  /** the variation the editor has selected (publish scope); null → all change-blockers */
  variation?: PublishGateVariation | null;
}

export function calculatePublishBlockers(input: PublishGateInput): PublishBlocker[] {
  const blockers: PublishBlocker[] = [];
  if (!input.titleFa?.trim()) blockers.push({ code: "title-fa", label: "FA title" });
  if (!input.titleEn?.trim()) blockers.push({ code: "title-en", label: "EN title" });
  const v = input.variation ?? null;
  if (!v || !v.formula.some((f) => f.isFlour && f.bakersPct > 0)) {
    blockers.push({ code: "flour", label: "≥1 flour in formula" });
  }
  if (!v || !(v.targetPieces > 0 && v.targetWeightPerPieceG > 0)) {
    blockers.push({ code: "target", label: "target (pieces×weight or total)" });
  }
  if (!v || !v.steps.some((s) => s.text_fa?.trim())) {
    blockers.push({ code: "steps-fa", label: "≥1 step with FA text" });
  }
  return blockers;
}

/** the chip's one-line form (same join the editor uses). */
export function blockerLabels(blockers: PublishBlocker[]): string[] {
  return blockers.map((b) => b.label);
}

/**
 * Publish-button gate: an UNPUBLISH click must stay possible even while
 * blocked (an incomplete recipe that somehow went live can always be
 * pulled back); a PUBLISH click is allowed only with zero blockers.
 */
export function gatePublishAction(
  action: "publish" | "unpublish",
  blockers: PublishBlocker[],
): boolean {
  return action === "publish" && blockers.length > 0;
}
