/**
 * step-image-picker.test.tsx — Rail E9 Win 4 (SSR): the per-step image
 * control's two states (empty placeholder + add button; set thumbnail +
 * remove affordance). Interaction is covered by the pure setStepImage tests.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StepImagePicker } from "./step-image-picker";

describe("Rail E9 Win 4 — StepImagePicker (SSR)", () => {
  it("11. renders the empty state with an add-image button", () => {
    const html = renderToString(
      <StepImagePicker value={null} onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("no image");
    expect(html).toContain("add image");
    expect(html).not.toContain("remove step image");
  });

  it("12. renders the chosen thumbnail when a value is set", () => {
    const html = renderToString(
      <StepImagePicker value="/uploads/step-1.jpg" onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("/uploads/step-1.jpg");
    expect(html).toContain("replace");
  });

  it("13. exposes a remove affordance once an image is present", () => {
    const html = renderToString(
      <StepImagePicker value="/uploads/step-1.jpg" onChange={() => {}} onRemove={() => {}} />,
    );
    expect(html).toContain("remove step image");
  });
});
