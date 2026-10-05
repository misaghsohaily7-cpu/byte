/**
 * undo-stack.test.ts — Rail E4: the 8 pure UndoStack contracts + keyboard
 * intent (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y).
 */
import { describe, expect, it, vi } from "vitest";

import { UndoStack, undoKeyIntent, UNDO_STACK_MAX } from "./undo-stack";

describe("Rail E4 — UndoStack (pure)", () => {
  it("1. push + undo returns the last snapshot", () => {
    const s = new UndoStack();
    s.push("A", "first");
    s.push("B", "second");
    expect(s.undo()?.snapshot).toBe("B");
  });

  it("2. undo + redo returns the undone snapshot", () => {
    const s = new UndoStack();
    s.push("A", "first");
    s.push("B", "second");
    expect(s.undo()?.snapshot).toBe("B");
    expect(s.redo()?.snapshot).toBe("B");
    expect(s.undo()?.snapshot).toBe("B"); // back at the top after redo
  });

  it("3. a new push CLEARS the redo branch", () => {
    const s = new UndoStack();
    s.push("A", "first");
    s.push("B", "second");
    s.undo();
    expect(s.canRedo()).toBe(true);
    s.push("C", "third");
    expect(s.canRedo()).toBe(false);
    expect(s.redo()).toBeNull();
  });

  it("4. max size is respected — the OLDEST checkpoint drops", () => {
    const s = new UndoStack(3);
    s.push("A", "a");
    s.push("B", "b");
    s.push("C", "c");
    s.push("D", "d");
    expect(s.size().past).toBe(3);
    expect(s.undo()?.snapshot).toBe("D");
    expect(s.undo()?.snapshot).toBe("C");
    expect(s.undo()?.snapshot).toBe("B");
    expect(s.undo()).toBeNull(); // A was shifted out
  });

  it("5. undo on an empty stack returns null", () => {
    expect(new UndoStack().undo()).toBeNull();
  });

  it("6. redo on an empty stack returns null", () => {
    expect(new UndoStack().redo()).toBeNull();
  });

  it("7. canUndo/canRedo reflect the stack state across the cycle", () => {
    const s = new UndoStack();
    expect(s.canUndo()).toBe(false);
    expect(s.canRedo()).toBe(false);
    s.push("A", "a");
    expect(s.canUndo()).toBe(true);
    s.undo();
    expect(s.canUndo()).toBe(false);
    expect(s.canRedo()).toBe(true);
    s.redo();
    expect(s.canUndo()).toBe(true);
    expect(s.canRedo()).toBe(false);
  });

  it("8. lastLabel returns the NEXT undo target's label (null when empty)", () => {
    const s = new UndoStack();
    expect(s.lastLabel()).toBeNull();
    s.push("A", "Base fields edit");
    s.push("B", "Formula / variation edit");
    expect(s.lastLabel()).toBe("Formula / variation edit");
    s.undo();
    expect(s.lastLabel()).toBe("Base fields edit");
  });

  it("default max is the documented 20", () => {
    const s = new UndoStack();
    for (let i = 0; i < 25; i++) s.push(`s${i}`, `edit ${i}`);
    expect(UNDO_STACK_MAX).toBe(20);
    expect(s.size().past).toBe(20);
  });
});

describe("Rail E4 — undoKeyIntent", () => {
  const ev = (over: Partial<Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey">>) => ({
    key: "z",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    ...over,
  });

  it("9. Ctrl+Z (and Cmd+Z) map to undo", () => {
    expect(undoKeyIntent(ev({}))).toBe("undo");
    expect(undoKeyIntent(ev({ ctrlKey: false, metaKey: true }))).toBe("undo");
  });

  it("10. Ctrl+Shift+Z (and Ctrl+Y) map to redo", () => {
    expect(undoKeyIntent(ev({ shiftKey: true }))).toBe("redo");
    expect(undoKeyIntent(ev({ key: "y" }))).toBe("redo");
  });

  it("plain letters / other modifiers are ignored", () => {
    expect(undoKeyIntent(ev({ ctrlKey: false }))).toBeNull();
    expect(undoKeyIntent(ev({ key: "a" }))).toBeNull();
    expect(undoKeyIntent(ev({ key: "z", ctrlKey: false, metaKey: false }))).toBeNull();
  });
});

describe("Rail E4 — timestamps", () => {
  it("checkpoints carry the epoch-ms time they were taken", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-05T10:00:00Z"));
    const s = new UndoStack();
    s.push("A", "a");
    expect(s.undo()?.timestamp).toBe(Date.parse("2026-10-05T10:00:00Z"));
    vi.useRealTimers();
  });
});
