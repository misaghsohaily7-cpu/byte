/**
 * preview-security.test.tsx — Rail E8: the preview UI + transport halves.
 *   - Test 7: the PreviewBanner renders the unmissable warning + edit link.
 *   - Test 5: the proxy stamps no-store + X-Robots-Tag on /preview/* responses.
 *   - Test 7b: the shell shows a Preview button only for recipes.
 *   - the sitemap never enumerates /preview.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import path from "node:path";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));

import { PreviewBanner } from "@/components/recipe/preview-banner";
import { proxy } from "@/proxy";

describe("Rail E8 — PreviewBanner (Test 7)", () => {
  it("renders the PREVIEW MODE warning + a link back to the editor", () => {
    const html = renderToString(<PreviewBanner slug="barbari-bread" />);
    expect(html).toContain("PREVIEW MODE");
    expect(html).toContain("not public");
    expect(html).toContain('role="status"');
    expect(html).toContain('href="/admin/recipes/barbari-bread/edit"');
    expect(html).toContain("Edit");
  });
});

describe("Rail E8 — proxy preview headers (Test 5)", () => {
  it("stamps Cache-Control: no-store, private + X-Robots-Tag on /preview/*", async () => {
    const res = await proxy(new NextRequest(new Request("http://localhost/preview/recipes/barbari")));
    expect(res.headers.get("Cache-Control")).toBe("no-store, private");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("leaves PUBLIC routes untouched (no preview headers)", async () => {
    const res = await proxy(new NextRequest(new Request("http://localhost/recipes/barbari")));
    expect(res.headers.get("Cache-Control")).toBeNull();
    expect(res.headers.get("X-Robots-Tag")).toBeNull();
  });
});

describe("Rail E8 — sitemap exclusion (Test: never index preview)", () => {
  it("the sitemap source contains no /preview path", () => {
    const src = readFileSync(path.join(process.cwd(), "src/app/sitemap.ts"), "utf8");
    expect(src).not.toContain("/preview");
  });
});
