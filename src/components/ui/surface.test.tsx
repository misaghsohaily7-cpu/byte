import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Surface } from "@/components/ui/surface";

describe("BYTE surface family", () => {
  it("provides one shared raised frame and an opt-in card lift", () => {
    const html = renderToStaticMarkup(
      <Surface variant="raised" interactive className="p-4">Content</Surface>,
    );

    expect(html).toContain('data-slot="surface"');
    expect(html).toContain("surface-raised");
    expect(html).toContain("hover-lift");
    expect(html).toContain("card-hover");
    expect(html).toContain("p-4");
  });
});
