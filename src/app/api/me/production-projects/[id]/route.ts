import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logError } from "@/lib/logger";
import { rateLimitAsync } from "@/lib/rate-limit";
import { ProductionProjectSchema } from "@/lib/production-project";
import { readBoundedJson } from "@/lib/bounded-json";
import { requireProductionProjectAccess } from "@/lib/production-project-access";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function PATCH(request: Request, { params }: Context) {
  const gate = await requireProductionProjectAccess(true);
  if (!gate.ok) return gate.res;
  if (!(await rateLimitAsync(`production-projects:${gate.userId}`, 20, 60_000))) {
    return privateJson({ error: "rate_limited" }, 429);
  }
  const body = await readBoundedJson(request, 96_000);
  if (!body.ok) return privateJson({ error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" }, body.reason === "too_large" ? 413 : 400);
  const parsed = ProductionProjectSchema.safeParse(body.value);
  if (!parsed.success) return privateJson({ error: "invalid_project", issues: parsed.error.issues }, 400);

  try {
    const { id } = await params;
    const result = await db.productionProject.updateMany({
      where: { id, userId: gate.userId },
      data: { title: parsed.data.title, scenarios: parsed.data.scenarios },
    });
    if (!result.count) return privateJson({ error: "not_found" }, 404);
    const project = await db.productionProject.findFirst({
      where: { id, userId: gate.userId },
      select: { id: true, title: true, scenarios: true, createdAt: true, updatedAt: true },
    });
    return privateJson({ project });
  } catch (error) {
    logError("[api/me/production-projects PATCH]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  // Owners retain the right to remove their own personal data after expiry.
  const gate = await requireProductionProjectAccess(true, true);
  if (!gate.ok) return gate.res;
  if (!(await rateLimitAsync(`production-projects:${gate.userId}`, 20, 60_000))) {
    return privateJson({ error: "rate_limited" }, 429);
  }
  try {
    const { id } = await params;
    const result = await db.productionProject.deleteMany({ where: { id, userId: gate.userId } });
    return result.count ? privateJson({ ok: true }) : privateJson({ error: "not_found" }, 404);
  } catch (error) {
    logError("[api/me/production-projects DELETE]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}
