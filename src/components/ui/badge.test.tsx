import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";

describe("BYTE badge family", () => {
  it("uses the shared compact label frame", () => {
    const html = renderToStaticMarkup(<Badge>Draft</Badge>);

    expect(html).toContain('data-slot="badge"');
    expect(html).toContain("rounded-base");
    expect(html).toContain("border-2");
    expect(html).toContain("font-mono");
    expect(html).toContain("bg-secondary-background");
  });

  it("keeps accent text readable in both themes", () => {
    const html = renderToStaticMarkup(
      <>
        <Badge variant="mustard">Featured</Badge>
        <Badge variant="solidLeaf">Published</Badge>
      </>,
    );

    expect(html).toContain("text-ink-on-accent");
    expect(html).toContain("bg-leaf-deep");
    expect(html).toContain("text-surface");
  });
});
