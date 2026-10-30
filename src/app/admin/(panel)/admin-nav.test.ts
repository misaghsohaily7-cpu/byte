/**
 * Editor navigation is intentionally limited to recipe authoring. Admin
 * registries, moderation, imports and user management stay admin-only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const chrome = readFileSync(
  path.join(process.cwd(), "src/app/admin/(panel)/admin-chrome.tsx"),
  "utf8",
);

const EXPECTED_EDITOR_NAV = ["/admin/recipes"];

describe("Editor nav — least privilege", () => {
  it("EDITOR_NAV exposes only the recipe-authoring surface", () => {
    for (const href of EXPECTED_EDITOR_NAV) {
      expect(chrome, `${href} missing from EDITOR_NAV`).toContain(`"${href}"`);
    }
    const setSource = chrome.slice(
      chrome.indexOf("const EDITOR_NAV"),
      chrome.indexOf("]);", chrome.indexOf("const EDITOR_NAV")),
    );
    expect(setSource.match(/"\/admin\//g)).toHaveLength(1);
  });

  it("global and moderation surfaces never enter the editor set", () => {
    const setSource = chrome.slice(
      chrome.indexOf("const EDITOR_NAV"),
      chrome.indexOf("]);", chrome.indexOf("const EDITOR_NAV")),
    );
    for (const adminOnly of ["/admin/settings", "/admin/users", "/admin/members", "/admin/payments", "/admin/partners", "/admin/comments"]) {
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
