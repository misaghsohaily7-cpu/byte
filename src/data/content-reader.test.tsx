import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleContentProvider, ContentProvider, ProductContentProvider, RecipeContentProvider, useContent } from "./client";
import { createContentReader, type ContentSnapshot } from "./content-reader";
import { catalogSnapshot } from "./catalog-snapshot";
import recipes from "./recipes.json";
import type { Product, RecipeFamily } from "./types";
const family = (Array.isArray(recipes) ? recipes[0] : Object.values(recipes)[0]) as unknown as RecipeFamily;
const snapshot = (title: string): ContentSnapshot => ({
  verticals: [], ingredients: [], tags: [], articles: [], products: [],
  recipes: [{ ...family, slug: "test", title_en: title }],
});
function Title() { return <span>{useContent().getRecipeBySlug("test")?.title_en}</span>; }
function Steps() { return <span>{useContent().getRecipeBySlug("test")?.variations[0]?.steps.length}</span>; }
const article = {
  id: "article-id", slug: "article", title_fa: "مقاله", title_en: "Article",
  excerpt_fa: "خلاصه", excerpt_en: "Summary", body_fa: [{ type: "paragraph" as const, text: "متن کامل" }],
  body_en: [{ type: "paragraph" as const, text: "Full body" }], cover: "/cover.webp", vertical: "cooking",
  tags: [], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], publish_date: "2026-01-01",
};
function ArticleBody() { return <span>{useContent().getArticleBySlug("article")?.body_fa.length}</span>; }
const product: Product = {
  id: "product-id", slug: "pan", name_fa: "تابه", name_en: "Pan", blurb_fa: "توضیح", blurb_en: "Blurb",
  image: "/pan.webp", images: ["/pan-side.webp"], why_chose_fa: "چرا انتخاب کردیم؟", why_chose_en: "Why we chose it",
  vertical: "cooking", published: true, tags: [], related_recipe_ids: [], related_article_ids: [],
  related_product_ids: [], in_stock: true, sku: "PAN-1",
};
function ProductDetails() {
  const current = useContent().getProductBySlug("pan");
  return <span>{`${current?.images?.length ?? 0}:${current?.why_chose_fa ?? ""}`}</span>;
}
describe("isolated content readers", () => {
  it("nested providers do not replace a sibling's catalog", () => {
    const html = renderToStaticMarkup(<ContentProvider content={snapshot("outer")}><Title /><ContentProvider content={snapshot("inner")}><Title /></ContentProvider><Title /></ContentProvider>);
    expect(html).toBe("<span>outer</span><span>inner</span><span>outer</span>");
  });
  it("independent readers retain their own lookup indexes", () => {
    const first = createContentReader(snapshot("first"));
    const second = createContentReader(snapshot("second"));
    expect(second.getRecipeBySlug("test")?.title_en).toBe("second");
    expect(first.getRecipeBySlug("test")?.title_en).toBe("first");
  });
  it("resolves legacy backend IDs as well as slugs and ignores removed references", () => {
    const legacyRecipe = { ...family, id: "recipe-id", slug: "test" };
    const reader = createContentReader({
      ...snapshot("legacy"),
      recipes: [legacyRecipe],
      articles: [article],
      products: [product],
    });
    expect(reader.getRecipeBySlug("recipe-id")?.slug).toBe("test");
    expect(reader.getArticleBySlug("article-id")?.slug).toBe("article");
    expect(reader.getProductBySlug("product-id")?.slug).toBe("pan");
    expect(reader.getProductBySlug("removed-product")).toBeUndefined();
  });
  it("omits instructions in catalog payload, restores selected detail without mutating parent", () => {
    const full = snapshot("detail");
    expect(full.recipes[0].variations[0].steps.length).toBeGreaterThan(0);
    const compact = catalogSnapshot(full);
    expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(full).length);
    const html = renderToStaticMarkup(<ContentProvider content={compact}><Steps /><RecipeContentProvider recipe={full.recipes[0]}><Steps /></RecipeContentProvider><Steps /></ContentProvider>);
    expect(html).toBe(`<span>0</span><span>${full.recipes[0].variations[0].steps.length}</span><span>0</span>`);
    expect(compact.recipes[0].variations[0].steps).toEqual([]);
    expect(createContentReader(compact).searchByte("test")).toEqual(createContentReader(full).searchByte("test"));
  });
  it("omits full article bodies from the catalog and restores only the opened article", () => {
    const full = { ...snapshot("article"), articles: [article] };
    const compact = catalogSnapshot(full);
    const html = renderToStaticMarkup(
      <ContentProvider content={compact}>
        <ArticleBody />
        <ArticleContentProvider article={article}><ArticleBody /></ArticleContentProvider>
        <ArticleBody />
      </ContentProvider>,
    );
    expect(html).toBe("<span>0</span><span>1</span><span>0</span>");
    expect(compact.articles[0].body_fa).toEqual([]);
    expect(full.articles[0].body_fa).toHaveLength(1);
    expect(createContentReader(full).searchByte("Full body").some(hit => hit.type === "article")).toBe(true);
    expect(createContentReader(compact).searchByte("Full body")).toEqual([]);
  });
  it("omits product gallery/editorial detail from catalog and restores it on product page", () => {
    const full = { ...snapshot("product"), products: [product] };
    const compact = catalogSnapshot(full);
    const html = renderToStaticMarkup(
      <ContentProvider content={compact}>
        <ProductDetails />
        <ProductContentProvider product={product}><ProductDetails /></ProductContentProvider>
        <ProductDetails />
      </ContentProvider>,
    );
    expect(html).toBe("<span>0:</span><span>1:چرا انتخاب کردیم؟</span><span>0:</span>");
    expect(compact.products[0].images).toBeUndefined();
    expect(compact.products[0].why_chose_fa).toBeUndefined();
  });

  it("merges full ingredient measurement facts in RecipeContentProvider without mutating parent", () => {
    const stubCatalog: ContentSnapshot = {
      ...snapshot("bread"),
      ingredients: [{ id: "bread-flour", name_fa: "آرد نان", name_en: "Bread Flour", type: "flour" }],
    };
    function FlourDensity() {
      const flour = useContent().getIngredient("bread-flour");
      return <span>{String(flour?.cup_weight_g ?? "none")}</span>;
    }
    const html = renderToStaticMarkup(
      <ContentProvider content={stubCatalog}>
        <FlourDensity />
        <RecipeContentProvider
          recipe={family}
          ingredients={[
            {
              id: "bread-flour",
              name_fa: "آرد نان",
              name_en: "Bread Flour",
              type: "flour",
              density_g_per_ml: 0.53,
              cup_weight_g: 127,
              piece_weight_g: null,
            },
          ]}
        >
          <FlourDensity />
        </RecipeContentProvider>
        <FlourDensity />
      </ContentProvider>,
    );
    expect(html).toBe("<span>none</span><span>127</span><span>none</span>");
    expect(stubCatalog.ingredients[0].cup_weight_g).toBeUndefined();
  });
});
