import { queryPublicRecipesPage } from "@/data";
import { parsePagination, v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";
import { resolveViewer } from "@/lib/membership";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = new Set(["newest", "az", "quickest", "featured"]);

/** GET /api/v1/recipes — SQL-paginated recipe cards filtered by vertical/tag/ingredient/query. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, pageSize } = parsePagination(searchParams, 24);
  const rawSort = searchParams.get("sort") ?? "";
  const sort = ALLOWED_SORTS.has(rawSort)
    ? (rawSort as "newest" | "az" | "quickest" | "featured")
    : "newest";
  const ingredient = searchParams.get("ingredient")?.trim() || undefined;

  try {
    const viewer = ingredient ? await resolveViewer() : null;
    const accessLevel = viewer?.accessLevel ?? "public";
    const result = await queryPublicRecipesPage({
      page,
      pageSize,
      vertical: searchParams.get("vertical") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      difficulty: searchParams.get("difficulty") ?? undefined,
      tag: searchParams.get("tag") ?? undefined,
      ingredient,
      q: searchParams.get("q") ?? undefined,
      sort,
      accessLevel,
    });
    const isPrivate = Boolean(
      ingredient && viewer && (viewer.userId !== null || viewer.accessLevel !== "public"),
    );
    return v1Ok(result, { cache: isPrivate ? "private" : "public" });
  } catch (error) {
    logError("[api/v1/recipes GET]", error);
    return v1Error("server_error", 500);
  }
}
