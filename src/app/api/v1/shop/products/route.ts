import { queryPublicProductsPage } from "@/data";
import { parsePagination, v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET /api/v1/shop/products — SQL-paginated published pantry products. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, 24);
  const rawInStock = searchParams.get("inStock");
  const inStockOnly = rawInStock === "1" || rawInStock === "true";

  try {
    const result = await queryPublicProductsPage({
      page,
      pageSize,
      vertical: searchParams.get("vertical") ?? undefined,
      tag: searchParams.get("tag") ?? undefined,
      inStockOnly,
      q: searchParams.get("q") ?? undefined,
    });
    return v1Ok(result, { cache: "public" });
  } catch (error) {
    logError("[api/v1/shop/products GET]", error);
    return v1Error("server_error", 500);
  }
}
