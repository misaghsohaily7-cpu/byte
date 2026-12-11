/**
 * Role ownership & isolation invariants across Editor/Creator, Partner, and Admin surfaces.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(process.cwd(), relPath), "utf8").replace(/\r\n/g, "\n");
}

describe("Editor / Creator content isolation", () => {
  it("scopes recipe listing and detail pages to viewer.userId for non-admin editors/creators", () => {
    const recipesListPage = readRepoFile("src/app/admin/(panel)/recipes/page.tsx");
    expect(recipesListPage).toContain("viewer?.recipeOnly ? { authorId: viewer.userId }");

    const recipeEditPage = readRepoFile("src/app/admin/(panel)/recipes/[id]/edit/page.tsx");
    expect(recipeEditPage).toContain("if (authorScoped && recipe.authorId !== viewer.userId) notFound()");

    const recipeRedirectPage = readRepoFile("src/app/admin/(panel)/recipes/[id]/page.tsx");
    expect(recipeRedirectPage).toContain("recipe.authorId !== viewer?.userId) notFound()");

    const variationEditPage = readRepoFile("src/app/admin/(panel)/recipes/[id]/[variation]/edit/page.tsx");
    expect(variationEditPage).toContain("requireRecipeAuthor(recipeSlug)");
  });

  it("protects admin recipe, variation, playlist, and article/product APIs by ownership or admin role", () => {
    const recipesApi = readRepoFile("src/app/api/admin/recipes/route.ts");
    expect(recipesApi).toContain("guard.creatorOnly ? { authorId: guard.userId }");

    const recipeDetailApi = readRepoFile("src/app/api/admin/recipes/[id]/route.ts");
    expect(recipeDetailApi).toContain("requireRecipeAuthor(id)");

    const recipeEditApi = readRepoFile("src/app/api/admin/recipes/[id]/edit/route.ts");
    expect(recipeEditApi).toContain("requireRecipeAuthor");

    const playlistRepo = readRepoFile("src/lib/repositories/playlists.ts");
    expect(playlistRepo).toContain("const where = isAdmin ? undefined : { createdById: actorId }");
    expect(playlistRepo).toContain("where: { id, ...(isAdmin ? {} : { createdById: actorId }) }");

    const articleDetailApi = readRepoFile("src/app/api/admin/articles/[id]/route.ts");
    expect(articleDetailApi).toContain("requirePanel()");

    const productDetailApi = readRepoFile("src/app/api/admin/products/[id]/route.ts");
    expect(productDetailApi).toContain("requirePanel()");
  });
});

describe("Partner isolation", () => {
  it("scopes every partner product, recipe, and edit query strictly to guard.partner.id", () => {
    const partnerRepo = readRepoFile("src/lib/repositories/partners.ts");
    expect(partnerRepo).toContain("db.product.findMany({\n    where: { partnerId }");
    expect(partnerRepo).toContain("db.recipe.findMany({\n    where: { partnerId }");
    expect(partnerRepo).toContain("db.product.updateMany({ where: { id, partnerId }");
    expect(partnerRepo).toContain("db.product.deleteMany({ where: { id, partnerId }");
    expect(partnerRepo).toContain("db.recipe.updateMany({ where: { id, partnerId }");
    expect(partnerRepo).toContain("db.recipe.deleteMany({ where: { id, partnerId }");

    const partnerProductEditPage = readRepoFile("src/app/partner/(dash)/products/[id]/edit/page.tsx");
    expect(partnerProductEditPage).toContain("where: { id, partnerId: partner.id }");

    const partnerRecipeEditPage = readRepoFile("src/app/partner/(dash)/recipes/[id]/edit/page.tsx");
    expect(partnerRecipeEditPage).toContain("where: { id, partnerId: partner.id }");

    const partnerOrdersDetailApi = readRepoFile("src/app/api/partner/orders/[id]/route.ts");
    expect(partnerOrdersDetailApi).toContain("updatePartnerFulfillment(guard.partner.id, id");
  });
});

describe("Admin-only analytics and merged approvals gates", () => {
  it("restricts /admin/analytics and /admin/approvals to admin role", () => {
    const analyticsPage = readRepoFile("src/app/admin/(panel)/analytics/page.tsx");
    expect(analyticsPage).toContain("isAdminRole(viewer.role)");
    expect(analyticsPage).toContain("AdminForbidden");

    const approvalsPage = readRepoFile("src/app/admin/(panel)/approvals/page.tsx");
    expect(approvalsPage).toContain("isAdminRole(viewer.role)");
    expect(approvalsPage).toContain("AdminForbidden");
  });
});
