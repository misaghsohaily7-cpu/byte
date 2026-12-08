import { getTags, getVerticals } from "@/data";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

/** GET /api/v1/worlds — public food worlds (+ optional tag registry via ?includeTags=1). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawIncludeTags = searchParams.get("includeTags");
  const includeTags = rawIncludeTags === "1" || rawIncludeTags === "true";

  try {
    const [verticals, tags] = await Promise.all([
      getVerticals(),
      includeTags ? getTags() : Promise.resolve(undefined),
    ]);
    return v1Ok(
      { verticals, ...(tags ? { tags } : {}) },
      { cache: "public" },
    );
  } catch (error) {
    logError("[api/v1/worlds GET]", error);
    return v1Error("server_error", 500);
  }
}
