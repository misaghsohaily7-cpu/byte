import {
  queryPublicArticlesPage,
  queryPublicProductsPage,
  queryPublicRecipesPage,
  type PaginatedResult,
} from "@/data";
import { parsePagination, v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

type SearchType = "all" | "recipes" | "articles" | "products";

const SEARCH_TYPES = new Set<SearchType>(["all", "recipes", "articles", "products"]);

function emptyPage<T>(page: number, pageSize: number): PaginatedResult<T> {
  return { items: [], total: 0, page, pageSize, totalPages: 1 };
}

/** GET /api/v1/search — SQL-paginated cross-catalog search over recipes, articles, and products. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const rawType = (searchParams.get("type") ?? "all").trim();
  const type: SearchType = SEARCH_TYPES.has(rawType as SearchType)
    ? (rawType as SearchType)
    : "all";
  const { page, pageSize } = parsePagination(searchParams, 12);

  if (!q) {
    return v1Ok(
      {
        query: "",
        type,
        recipes: emptyPage(page, pageSize),
        articles: emptyPage(page, pageSize),
        products: emptyPage(page, pageSize),
      },
      { cache: "public" },
    );
  }

  try {
    const [recipes, articles, products] = await Promise.all([
      type === "all" || type === "recipes"
        ? queryPublicRecipesPage({ q, page, pageSize })
        : Promise.resolve(emptyPage(page, pageSize)),
      type === "all" || type === "articles"
        ? queryPublicArticlesPage({ q, page, pageSize })
        : Promise.resolve(emptyPage(page, pageSize)),
      type === "all" || type === "products"
        ? queryPublicProductsPage({ q, page, pageSize })
        : Promise.resolve(emptyPage(page, pageSize)),
    ]);

    return v1Ok(
      { query: q, type, recipes, articles, products },
      { cache: "public" },
    );
  } catch (error) {
    logError("[api/v1/search GET]", error);
    return v1Error("server_error", 500);
  }
}
