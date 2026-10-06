/**
 * step-image.ts — Rail E9 Win 4: PURE helpers for a step's optional image.
 * The step JSON shape (text_fa/text_en/timer_min/is_pro_tip/image) already
 * carries `image`; these helpers make set/clear testable without a DOM.
 */

export type StepWithImage = { image?: string };

/** Immutably set (url) or clear (null) the image on step `index`. */
export function setStepImage<T extends StepWithImage>(
  steps: readonly T[],
  index: number,
  image: string | null,
): T[] {
  return steps.map((s, i) => {
    if (i !== index) return s;
    const next = { ...s };
    if (image) next.image = image;
    else delete next.image;
    return next;
  });
}
