/**
 * admin-nav.test.ts — Rail E2: pins the EDITOR nav deck against the
 * verified guard matrix. Every editor-nav destination must be an
 * editor-accessible surface (requirePanel API + no admin-only page gate),
 * and the OWNERS group must stay admin-only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const chrome = readFileSync(
  path.join(process.cwd(), "src/app/admin/(panel)/admin-chrome.tsx"),
  "utf8",
);

/** the E2-widened editor deck from the source of truth */
const EXPECTED_EDITOR_NAV = [
  "/admin/content",
  "/admin/recipes",
  "/admin/approvals",
  "/admin/ingredients",
  "/admin/tags",
  "/admin/media",
  "/admin/import",
];

describe("Rail E2 — editor nav exposes the hidden lists", () => {
  it("EDITOR_NAV carries every editor-accessible list", () => {
    for (const href of EXPECTED_EDITOR_NAV) {
      expect(chrome, `${href} missing from EDITOR_NAV`).toContain(`"${href}"`);
    }
  });

  it("admin-only OWNERS destinations never enter the editor set", () => {
    const setSource = chrome.slice(
      chrome.indexOf("const EDITOR_NAV"),
      chrome.indexOf("]);", chrome.indexOf("const EDITOR_NAV")),
    );
    for (const adminOnly of ["/admin/settings", "/admin/users", "/admin/members", "/admin/partners", "/admin/comments"]) {
      expect(setSource).not.toContain(adminOnly);
    }
  });

  it("each editor-nav API is requirePanel (never requireAdmin)", () => {
    for (const p of ["recipes", "tags", "media", "import", "ingredients"]) {
      const api = readFileSync(
        path.join(process.cwd(), `src/app/api/admin/${p}/route.ts`),
        "utf8",
      );
      expect(api, `${p} API must be requirePanel`).toContain("requirePanel");
      expect(api, `${p} API must NOT be requireAdmin`).not.toContain("requireAdmin");
    }
  });
});
