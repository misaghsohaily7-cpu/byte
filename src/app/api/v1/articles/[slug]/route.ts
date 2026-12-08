import { v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";
import { resolveViewer } from "@/lib/membership";
import { getSiteArticle } from "@/lib/site-content";

export const dynamic = "force-dynamic";

/** GET /api/v1/articles/[slug] — access-resolved article detail. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  try {
    const [viewer, article] = await Promise.all([
      resolveViewer(),
      getSiteArticle(slug),
    ]);

    if (!article) {
      return v1Error("not_found", 404);
    }

    const isAnonymousPublic = viewer.userId === null && viewer.accessLevel === "public";
    return v1Ok(
      { article },
      { cache: isAnonymousPublic ? "public" : "private" },
    );
  } catch (error) {
    logError("[api/v1/articles/[slug] GET]", error);
    return v1Error("server_error", 500);
  }
}
