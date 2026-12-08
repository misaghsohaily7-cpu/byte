import { getPublicProductBySlug } from "@/data";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET /api/v1/shop/products/[slug] — single published product detail. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  try {
    const product = await getPublicProductBySlug(slug);
    if (!product) {
      return v1Error("not_found", 404);
    }
    return v1Ok({ product }, { cache: "public" });
  } catch (error) {
    logError("[api/v1/shop/products/[slug] GET]", error);
    return v1Error("server_error", 500);
  }
}
