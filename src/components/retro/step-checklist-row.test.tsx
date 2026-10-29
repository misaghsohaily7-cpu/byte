/**
 * step-checklist-row.test.tsx — Rail E9 Win 4 (public render): the recipe
 * METHOD rows show optional photos and the progress connector only when requested.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StepChecklistRow } from "./step-checklist-row";

const render = (image?: string, checked = false, sequence = false) =>
  renderToString(
    <ul>
      <StepChecklistRow index={0} text="مخلوط کنید" checked={checked} onToggle={() => {}} image={image} timerMin={5} proTip sequence={sequence} />
    </ul>,
  );

/** React SSR splits dynamic/text children with <!-- --> comments. */
const text = (html: string) => html.replace(/<!-- -->/g, "");

describe("Rail E9 Win 4 — StepChecklistRow image (SSR)", () => {
  it("14a. renders the step image when present", () => {
    const html = render("/uploads/step-photo.jpg");
    expect(html).toContain("<img");
    expect(html).toContain("/uploads/step-photo.jpg");
  });

  it("14b. renders no <img> when the step has no image", () => {
    expect(render()).not.toContain("<img");
  });

  it("still renders the text, timer and PRO chip", () => {
    const html = text(render());
    expect(html).toContain("مخلوط کنید");
    expect(html).toContain("5 MIN");
    expect(html).toContain("PRO");
  });

  it("draws a logical-direction sequence connector that fills when checked", () => {
    const incomplete = render(undefined, false, true);
    const complete = render(undefined, true, true);

    expect(incomplete).toContain("data-step-sequence-connector");
    // Checkbox center follows the row's 12px mobile / 16px sm logical inset.
    expect(incomplete).toContain("start-[23px]");
    expect(incomplete).toContain("sm:start-[27px]");
    expect(incomplete).toContain("scale-y-0");
    expect(complete).toContain("scale-y-100");
  });
});
