import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const apiRoot = path.join(process.cwd(), "src", "app", "api");

function routeFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory()
      ? routeFiles(fullPath)
      : entry.name === "route.ts"
        ? [fullPath]
        : [];
  });
}

function pageFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory()
      ? pageFiles(fullPath)
      : entry.name === "page.tsx"
        ? [fullPath]
        : [];
  });
}

function relativeRoute(file: string) {
  return path.relative(apiRoot, file).split(path.sep).join("/");
}

function content(file: string) {
  return readFileSync(file, "utf8");
}

describe("protected API route guard inventory", () => {
  const files = routeFiles(apiRoot);

  it("guards every admin endpoint, including bootstrap and variation-specific routes", () => {
    const adminRoutes = files.filter((file) => relativeRoute(file).startsWith("admin/"));
    expect(adminRoutes).toHaveLength(75);
    const unguarded = adminRoutes.filter((file) => {
      const route = relativeRoute(file);
      const source = content(file);
      if (route === "admin/setup/route.ts") {
        return !/tokenMatches\(|createInitialAdmin\(/.test(source);
      }
      return !/requirePanel\(|requirePanelOrCreator\(|requireAdmin\(|requireRecipeAuthor\(|requireVariationAuthor\(|currentAdmin\(/.test(source);
    });
    expect(unguarded.map(relativeRoute)).toEqual([]);
  });

  it("guards all personal-account APIs with the current live session identity", () => {
    const meRoutes = files.filter((file) => relativeRoute(file).startsWith("me/"));
    expect(meRoutes).toHaveLength(15);
    const unguarded = meRoutes.filter((file) => {
      const source = content(file);
      return !/requireLiveMe\(|requireProductionProjectAccess\(|sessionVersionMatches\(|resolveAccount\(/.test(source);
    });
    expect(unguarded.map(relativeRoute)).toEqual([]);
  });

  it("guards every partner API with an account or approved-partner check", () => {
    const partnerRoutes = files.filter((file) => relativeRoute(file).startsWith("partner/"));
    expect(partnerRoutes).toHaveLength(8);
    const unguarded = partnerRoutes.filter((file) =>
      !/requirePartner\(|requireSessionUser\(/.test(content(file)),
    );
    expect(unguarded.map(relativeRoute)).toEqual([]);
  });

  it("keeps admin pages behind the live-role and session-version layout gate", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src", "app", "admin", "(panel)", "layout.tsx"),
      "utf8",
    );
    expect(source).toMatch(/getServerSession\(/);
    expect(source).toMatch(/getLiveUser\(/);
    expect(source).toMatch(/canAccessPanel\(/);
    expect(source).toMatch(/sessionVersionMatches\(/);
  });

  it("guards every partner dashboard page at the page boundary", () => {
    const partnerRoot = path.join(process.cwd(), "src", "app", "partner", "(dash)");
    const pages = pageFiles(partnerRoot);
    expect(pages.length).toBeGreaterThan(0);
    const unguarded = pages.filter((file) =>
      !/requirePartnerPageUser\(|requireApprovedPartnerPage\(/.test(content(file)),
    );
    expect(unguarded.map((file) => path.relative(partnerRoot, file).split(path.sep).join("/"))).toEqual([]);
  });
});
