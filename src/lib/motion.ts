"use client";

/** Browser-native motion helpers; effects are attached explicitly by each action. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Content stays visible if animation is unavailable or disabled. */
export function animateMotion(
  element: HTMLElement | null,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation | null {
  if (!element || prefersReducedMotion() || typeof element.animate !== "function") return null;
  try {
    const animation = element.animate(keyframes, { fill: "backwards", ...options });
    // Cancellation on navigation is expected; never leave a rejected promise.
    void animation.finished.catch(() => {});
    return animation;
  } catch {
    return null;
  }
}

const BURST_COLORS = ["#211A12", "#7A4A2B", "#FFFDF6", "#F2B72E", "#2E9C5C", "#E8432D"] as const;

/** Twelve pixel squares fly outward from the original click position. */
export async function pixelBurst(anchor: HTMLElement | null): Promise<void> {
  if (!anchor || prefersReducedMotion() || typeof anchor.animate !== "function") return;
  // Capture before the caller replaces ADD TO CART with its quantity stepper.
  const rect = anchor.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden";
  const animations: Animation[] = [];
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const stop = () => animations.forEach((animation) => animation.cancel());
  const count = 12;
  const step = (Math.PI * 2) / count;

  try {
    document.body.appendChild(layer);
    for (let i = 0; i < count; i++) {
      const particle = document.createElement("div");
      const size = 5 + (i % 3) * 2;
      particle.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;background:${BURST_COLORS[i % BURST_COLORS.length]};image-rendering:pixelated`;
      layer.appendChild(particle);
      const x = Math.cos(step * i + 0.35) * (28 + (i % 4) * 11);
      const y = Math.sin(step * i + 0.35) * (28 + (i % 4) * 11) - 6;
      const animation = animateMotion(particle, [
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
      ], { duration: 520, easing: "cubic-bezier(0.215, 0.61, 0.355, 1)" });
      if (animation) animations.push(animation);
    }
    media.addEventListener("change", stop);
    await Promise.allSettled(animations.map((animation) => animation.finished));
  } finally {
    media.removeEventListener("change", stop);
    stop();
    layer.remove();
  }
}
