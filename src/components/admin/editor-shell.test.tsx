/**
 * editor-shell.test.tsx — Rail E4: SSR contract for the Undo/Redo toolbar.
 * Keyboard intent is pinned purely in undo-stack.test.ts; here we assert
 * the shell renders the controls with the correct disabled state + the
 * next-undo tooltip, and omits them when no bridge exists (articles/products).
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/recipes/x/edit",
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/admin/field-affordances", () => ({
  SlugChip: () => <span>slug-chip</span>,
}));

import { EditorShell } from "@/components/admin/editor-shell";

const base = {
  type: "RECIPE" as const,
  slug: "barbari",
  titleFa: "بربری",
  tabs: [{ key: "base", label: "BASE" }],
  activeTab: "base",
  onTabChange: () => {},
  publish: { published: false, statusFa: "draft", statusEn: "draft" },
  publishApi: "/api/admin/recipes/rc-1/publish",
  statusScope: "BASE",
  statusDirty: false,
  children: <div>island</div>,
};

describe("Rail E4 — Undo/Redo toolbar (SSR)", () => {
  it("11. renders the Undo button DISABLED when the stack is empty", () => {
    const html = renderToString(
      <EditorShell {...base} onUndo={() => {}} onRedo={() => {}} canUndo={false} canRedo={false} />,
    );
    expect(html).toContain('aria-label="Undo"');
    // the Undo button carries the disabled attribute
    const undoBtn = html.slice(html.indexOf('aria-label="Undo"') - 260, html.indexOf('aria-label="Undo"'));
    expect(undoBtn).toContain("disabled");
    expect(html).toContain("Undo — nothing to undo");
  });

  it("12. renders the Redo button DISABLED when there is nothing to redo", () => {
    const html = renderToString(
      <EditorShell {...base} onUndo={() => {}} onRedo={() => {}} canUndo canRedo={false} />,
    );
    const redoIdx = html.indexOf('aria-label="Redo"');
    expect(redoIdx).toBeGreaterThan(-1);
    const redoBtn = html.slice(redoIdx - 220, redoIdx);
    expect(redoBtn).toContain("disabled");
  });

  it("an enabled Undo shows the NEXT action label in the tooltip", () => {
    const html = renderToString(
      <EditorShell
        {...base}
        onUndo={() => {}}
        onRedo={() => {}}
        canUndo
        canRedo
        undoLabel="Formula / variations edit"
      />,
    );
    expect(html).toContain('aria-label="Undo: Formula / variations edit"');
    expect(html).toContain("title=\"Undo: Formula / variations edit\"");
    // enabled → the Undo button carries no disabled attribute
    const undoBtn = html.slice(html.indexOf('aria-label="Undo:') - 280, html.indexOf('aria-label="Undo:'));
    expect(undoBtn).not.toContain("disabled");
  });

  it("no bridge (articles/products) → NO undo/redo controls at all", () => {
    const html = renderToString(<EditorShell {...base} />);
    expect(html).not.toContain('aria-label="Undo"');
    expect(html).not.toContain('aria-label="Redo"');
  });
});

describe("Rail E8 — Preview button (Test 7b)", () => {
  it("a RECIPE shell shows a new-tab Preview link to the draft route", () => {
    const html = renderToString(<EditorShell {...base} />);
    expect(html).toContain('href="/preview/recipes/barbari"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Preview");
  });

  it("an ARTICLE shell shows NO recipe preview link", () => {
    const html = renderToString(<EditorShell {...base} type="ARTICLE" />);
    expect(html).not.toContain("/preview/recipes/");
  });
});
