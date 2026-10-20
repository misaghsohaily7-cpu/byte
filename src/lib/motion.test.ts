import { afterEach, describe, expect, it, vi } from "vitest";

const { registerPlugin } = vi.hoisted(() => ({ registerPlugin: vi.fn() }));

vi.mock("gsap", () => ({
  gsap: { registerPlugin },
}));

vi.mock("gsap/ScrollTrigger", () => ({
  ScrollTrigger: { name: "ScrollTrigger" },
}));

describe("lazy motion loading", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    registerPlugin.mockClear();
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
});
