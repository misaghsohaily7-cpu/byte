import { queryPublicArticlesPage } from "@/data";
import { parsePagination, v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET /api/v1/articles — SQL-paginated article summaries without editorial body blocks. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, 24);

  try {
    const result = await queryPublicArticlesPage({
      page,
      pageSize,
      vertical: searchParams.get("vertical") ?? undefined,
      tag: searchParams.get("tag") ?? undefined,
      q: searchParams.get("q") ?? undefined,
    });
    return v1Ok(result, { cache: "public" });
  } catch (error) {
    logError("[api/v1/articles GET]", error);
    return v1Error("server_error", 500);
  }
}
