import { afterEach, describe, expect, it, vi } from "vitest";
import { startPageMotion } from "./page-motion";

function setup(reduced = false) {
  const media = { matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const win = { matchMedia: () => media, innerHeight: 800, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal("window", win);
  const observers: Observer[] = [];
  class Observer {
    observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn();
    constructor(public callback: IntersectionObserverCallback, public options: IntersectionObserverInit) { observers.push(this); }
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  let reject!: (reason: Error) => void;
  const cancel = vi.fn(() => reject(new Error("navigation")));
  const animation = { finished: new Promise<void>((_, fail) => { reject = fail; }), cancel } as unknown as Animation;
  const element = { animate: vi.fn(() => animation) } as unknown as HTMLElement;
  const root = {
    querySelector: () => null,
    querySelectorAll: (selector: string) => selector === "[data-reveal]" ? [element] : [],
  } as unknown as Document;
  return { root, element, animation, cancel, observers, media, win };
}

afterEach(() => vi.unstubAllGlobals());

describe("page motion lifecycle", () => {
  it("reveals once and cancels active motion on navigation", () => {
    const { root, element, cancel, observers, media } = setup();
    const cleanup = startPageMotion(root);
    const observer = observers[0];
    const enter = { target: element, isIntersecting: true } as unknown as IntersectionObserverEntry;
    observer.callback([enter, enter], observer as unknown as IntersectionObserver);
    expect(element.animate).toHaveBeenCalledTimes(1);
    expect(element.animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ fill: "backwards" }));
    cleanup();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(observer.disconnect).toHaveBeenCalled();
    expect(media.removeEventListener).toHaveBeenCalled();
    observer.callback([enter], observer as unknown as IntersectionObserver);
    expect(element.animate).toHaveBeenCalledTimes(1);
  });

  it("updates the reveal boundary for a resized phone viewport", () => {
    const { root, observers, win } = setup();
    const cleanup = startPageMotion(root);
    expect(observers[0].options.rootMargin).toBe("0px 0px -96px 0px");
    win.innerHeight = 600;
    win.addEventListener.mock.calls[0][1]();
    expect(observers[0].disconnect).toHaveBeenCalled();
    expect(observers[1].options.rootMargin).toBe("0px 0px -72px 0px");
    cleanup();
  });

  it("cancels a delayed hero entrance if reduced motion is enabled", () => {
    const { element, cancel, media } = setup();
    const root = {
      querySelector: () => element,
      querySelectorAll: (selector: string) => selector === "[data-hero='title']" ? [element] : [],
    } as unknown as Document;
    const cleanup = startPageMotion(root);
    expect(element.animate).toHaveBeenCalledTimes(1);
    media.addEventListener.mock.calls[0][1]();
    expect(cancel).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it("leaves content visible when reduced motion or no observer is available", () => {
    const reduced = setup(true);
    startPageMotion(reduced.root)();
    expect(reduced.observers).toHaveLength(0);
    expect(reduced.element.animate).not.toHaveBeenCalled();
    const fallback = setup();
    vi.stubGlobal("IntersectionObserver", undefined);
    startPageMotion(fallback.root)();
    expect(fallback.element.animate).not.toHaveBeenCalled();
  });
});
