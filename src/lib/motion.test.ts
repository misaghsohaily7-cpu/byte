import { afterEach, describe, expect, it, vi } from "vitest";

const { registerPlugin, to } = vi.hoisted(() => ({ registerPlugin: vi.fn(), to: vi.fn() }));

vi.mock("gsap", () => ({
  gsap: { registerPlugin, to },
}));

vi.mock("gsap/ScrollTrigger", () => ({
  ScrollTrigger: { name: "ScrollTrigger" },
}));

describe("lazy motion loading", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    registerPlugin.mockClear();
    to.mockClear();
  });

  it("loads the core without registering ScrollTrigger until requested", async () => {
    vi.stubGlobal("window", {});
    const { loadMotion, loadScrollTrigger } = await import("./motion");

    expect(await loadMotion()).not.toBeNull();
    expect(registerPlugin).not.toHaveBeenCalled();

    expect(await loadScrollTrigger()).toBe(true);
    expect(registerPlugin).toHaveBeenCalledTimes(1);
    expect(registerPlugin).toHaveBeenCalledWith({ name: "ScrollTrigger" });
  });

  it("bursts from the click position even when the trigger is replaced immediately", async () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });

    const particles: Array<{ style: { cssText?: string } }> = [];
    const layer = {
      style: {} as { cssText?: string },
      setAttribute: vi.fn(),
      appendChild: vi.fn(),
      remove: vi.fn(),
    };
    vi.stubGlobal("document", {
      createElement: vi.fn(() => {
        const particle = { style: {} as { cssText?: string } };
        particles.push(particle);
        return particle;
      }),
      body: { appendChild: vi.fn() },
    });
    const createElement = vi.mocked(document.createElement);
    createElement.mockImplementationOnce(() => layer as unknown as HTMLElement);

    const anchor = {
      isConnected: false,
      getBoundingClientRect: () => ({ left: 100, top: 200, width: 40, height: 20 }),
    } as unknown as HTMLElement;
    const { pixelBurst } = await import("./motion");

    await pixelBurst(anchor);

    expect(document.body.appendChild).toHaveBeenCalledWith(layer);
    expect(particles).toHaveLength(12);
    expect(particles[0].style.cssText).toContain("left:120px;top:210px");
    expect(to).toHaveBeenCalledWith(particles, expect.objectContaining({ duration: 0.52 }));
  });
});
