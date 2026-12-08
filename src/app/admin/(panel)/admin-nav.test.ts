/**
 * Editor/Creator navigation is intentionally limited to authoring and playlists.
 * Admin registries, tools policy, moderation, imports and user management stay admin-only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const chrome = readFileSync(
  path.join(process.cwd(), "src/app/admin/(panel)/admin-chrome.tsx"),
  "utf8",
);

const EXPECTED_EDITOR_NAV = ["/creator/panel", "/admin/recipes", "/admin/playlists"];

function sliceEditorNav(): string {
  const start = chrome.indexOf("const EDITOR_NAV");
  const end = chrome.indexOf("];", start);
  return chrome.slice(start, end);
}

describe("Editor nav — least privilege", () => {
  it("EDITOR_NAV exposes only the unified creator panel and authoring routes", () => {
    const setSource = sliceEditorNav();
    for (const href of EXPECTED_EDITOR_NAV) {
      expect(chrome, `${href} missing from EDITOR_NAV`).toContain(`"${href}"`);
      expect(setSource).toContain(`"${href}"`);
    }
    const hrefMatches = setSource.match(/href:\s*"\/[^"]+"/g) ?? [];
    expect(hrefMatches).toHaveLength(EXPECTED_EDITOR_NAV.length);
  });

  it("global, tools, and moderation surfaces never enter the editor set", () => {
    const setSource = sliceEditorNav();
    for (const adminOnly of [
      "/admin/settings",
      "/admin/assistant",
      "/admin/tools",
      "/admin/ads",
      "/admin/users",
      "/admin/members",
      "/admin/payments",
      "/admin/partners",
      "/admin/comments",
    ]) {
      expect(setSource).not.toContain(adminOnly);
    }
  });

  it("recipe list and writes use the author-scoped guard", () => {
    const api = readFileSync(
      path.join(process.cwd(), "src/app/api/admin/recipes/route.ts"),
      "utf8",
    );
    expect(api).toContain("requirePanelOrCreator");
    expect(api).toContain("guard.creatorOnly ? { authorId: guard.userId }");
  });
});
