import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";
import { RetroButton } from "@/components/retro/retro-button";

describe("BYTE button family", () => {
  it("uses the shared primary key style by default", () => {
    const html = renderToStaticMarkup(<Button>Save</Button>);

    expect(html).toContain('data-slot="button"');
    expect(html).toContain("border-2");
    expect(html).toContain("pressable");
    expect(html).toContain("bg-brand-deep");
    expect(html).toContain("text-surface");
    expect(html).not.toContain("rounded-md");
  });

  it("maps the legacy RetroButton tones onto the shared variants", () => {
    const html = renderToStaticMarkup(
      <>
        <RetroButton tone="success">Add</RetroButton>
        <RetroButton tone="mustard" size="sm">Filter</RetroButton>
        <Button variant="outline" size="icon" aria-label="Close">×</Button>
      </>,
    );

    expect(html).toContain("bg-leaf");
    expect(html).toContain("bg-mustard");
    expect(html).toContain("text-ink-on-accent");
    expect(html).toContain("pressable-sm");
    expect(html).toContain('aria-label="Close"');
  });
});
