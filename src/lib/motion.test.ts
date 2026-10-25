import { afterEach, describe, expect, it, vi } from "vitest";
import { animateMotion, pixelBurst } from "./motion";

function fakeAnimation() {
  let finish!: () => void;
  let reject!: (reason: Error) => void;
  const finished = new Promise<void>((resolve, fail) => { finish = resolve; reject = fail; });
  const cancel = vi.fn(() => reject(new Error("cancelled")));
  return { animation: { finished, cancel } as unknown as Animation, finish, cancel };
}

function setupBurst(reduced = false) {
  const media = { matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal("window", { matchMedia: () => media });
  const layer = { style: {}, setAttribute: vi.fn(), appendChild: vi.fn(), remove: vi.fn() };
  const running: ReturnType<typeof fakeAnimation>[] = [];
  const particles: Array<{ style: { cssText?: string }; animate: ReturnType<typeof vi.fn> }> = [];
  const createElement = vi.fn(() => {
    const animation = fakeAnimation();
    running.push(animation);
    const particle = { style: {}, animate: vi.fn(() => animation.animation) };
    particles.push(particle);
    return particle;
  }).mockImplementationOnce(() => layer as never);
  vi.stubGlobal("document", { createElement, body: { appendChild: vi.fn() } });
  const anchor = {
    isConnected: false, animate: vi.fn(),
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 40, height: 20 }),
  } as unknown as HTMLElement;
  return { media, layer, running, particles, anchor, createElement };
}

afterEach(() => vi.unstubAllGlobals());

describe("native motion", () => {
  it("keeps content static when native animation is unavailable or fails", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(animateMotion({} as HTMLElement, [], { duration: 300 })).toBeNull();
    expect(animateMotion({ animate: () => { throw new Error("unsupported"); } } as unknown as HTMLElement, [], {})).toBeNull();
  });

  it("respects reduced motion without creating a decoration layer", async () => {
    const { anchor, createElement } = setupBurst(true);
    await pixelBurst(anchor);
    expect(createElement).not.toHaveBeenCalled();
    expect(animateMotion(anchor, [], {})).toBeNull();
    expect(anchor.animate).not.toHaveBeenCalled();
  });

  it("uses a replaced trigger's original position and removes every completed burst", async () => {
    const { anchor, particles, running, layer, media } = setupBurst();
    const complete = pixelBurst(anchor);
    expect(particles).toHaveLength(12);
    expect(particles[0].style.cssText).toContain("left:120px;top:210px");
    expect(particles[0].animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 520, fill: "backwards" }));
    expect(layer.remove).not.toHaveBeenCalled();
    running.forEach((item) => item.finish());
    await complete;
    expect(layer.remove).toHaveBeenCalledTimes(1);
    expect(media.removeEventListener).toHaveBeenCalled();
  });

  it("cancels and removes a burst when the user turns on reduced motion", async () => {
    const { anchor, running, layer, media } = setupBurst();
    const complete = pixelBurst(anchor);
    media.addEventListener.mock.calls[0][1]();
    await complete;
    expect(running.every((item) => item.cancel.mock.calls.length > 0)).toBe(true);
    expect(layer.remove).toHaveBeenCalledTimes(1);
  });
});
