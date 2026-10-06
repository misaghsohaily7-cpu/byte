/**
 * step-image.test.ts — Rail E9 Win 4 (pure step-image set/clear) and
 * Win 5 (pure Ctrl/Cmd+S predicate + the no-double-save / no-undo-clash
 * guarantees it rides on).
 */
import { describe, expect, it } from "vitest";

import { setStepImage } from "./step-image";
import { isSaveShortcut } from "./save-shortcut";
import { INITIAL_SAVE_STATE, canStartSave, saveReducer } from "./save-state";
import { undoKeyIntent } from "./undo-stack";

describe("Rail E9 Win 4 — setStepImage (pure)", () => {
  const steps = [{ text_fa: "a", image: "/old.jpg" }, { text_fa: "b" }];

  it("12. selects an image on the target step without touching siblings", () => {
    const out = setStepImage(steps, 1, "/new.jpg");
    expect(out[1].image).toBe("/new.jpg");
    expect(out[0].image).toBe("/old.jpg");
    expect(out).not.toBe(steps); // immutable
  });

  it("13. clearing removes the image key entirely (not an empty string)", () => {
    const out = setStepImage(steps, 0, null);
    expect("image" in out[0]).toBe(false);
    expect(out[1]).toEqual({ text_fa: "b" });
  });
});

describe("Rail E9 Win 5 — save shortcut predicate", () => {
  it("15. Ctrl+S is the save shortcut", () => {
    expect(isSaveShortcut({ ctrlKey: true, key: "s" })).toBe(true);
    expect(isSaveShortcut({ ctrlKey: true, key: "S" })).toBe(true);
  });

  it("16. Cmd+S (Mac) is the save shortcut", () => {
    expect(isSaveShortcut({ metaKey: true, key: "s" })).toBe(true);
  });

  it("17. an in-flight save is refused by the E6 guard (no duplicate save)", () => {
    const saving = saveReducer(INITIAL_SAVE_STATE, { type: "SAVE_START" });
    expect(saving.status).toBe("saving");
    expect(canStartSave(saving)).toBe(false); // saveNow returns early here
  });

  it("18. Ctrl+Z is undo, never a save", () => {
    const ctrlZ = { ctrlKey: true, metaKey: false, shiftKey: false, key: "z" };
    expect(isSaveShortcut(ctrlZ)).toBe(false);
    expect(undoKeyIntent(ctrlZ)).toBe("undo");
  });
});
