import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * R3-M Step 3 — REVALIDATE-ON-PUBLISH PLACEHOLDER.
 *
 * Real trigger lands with the R4 admin (publish/unpublish buttons call this
 * endpoint server-side after a successful write). Until then:
 *   - staff session (role=staff) OR `x-revalidate-secret` header matching
 *     process.env.REVALIDATE_SECRET may force it,
 *   - with neither configured/authorized it fails HONESTLY (503) and
 *     ISR (revalidate: 60) remains the only refresh path.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const provided = request.headers.get("x-revalidate-secret");

  let staffAuthorized = false;
  try {
    const session = await getServerSession(authOptions);
    staffAuthorized = session?.user?.role === "staff";
  } catch {
    staffAuthorized = false;
  }

  const secretAuthorized = Boolean(secret) && provided === secret;
  if (!staffAuthorized && !secretAuthorized) {
    return Response.json(
      {
        revalidated: false,
        reason: secret
          ? "unauthorized (need staff session or matching x-revalidate-secret)"
          : "not configured (set REVALIDATE_SECRET; real trigger lands with R4 admin)",
      },
      { status: secret ? 401 : 503 },
    );
  }

  revalidatePath("/", "layout");
  return Response.json({
    revalidated: true,
    scope: "layout /",
    triggeredBy: staffAuthorized ? "staff-session" : "secret",
  });
}
