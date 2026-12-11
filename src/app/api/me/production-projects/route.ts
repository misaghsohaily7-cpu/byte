import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logError } from "@/lib/logger";
import { rateLimitAsync } from "@/lib/rate-limit";
import { readBoundedJson } from "@/lib/bounded-json";
import { ProductionProjectSchema } from "@/lib/production-project";
import { requireProductionProjectAccess } from "@/lib/production-project-access";

export const dynamic = "force-dynamic";

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

/** Owners can always read their worksheets; expired Pro accounts are read-only. */
export async function GET() {
  const gate = await requireProductionProjectAccess();
  if (!gate.ok) return gate.res;

  try {
    const projects = await db.productionProject.findMany({
      where: { userId: gate.userId },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, title: true, scenarios: true, createdAt: true, updatedAt: true },
    });
    return privateJson({ projects, canEdit: gate.canEdit });
  } catch (error) {
    logError("[api/me/production-projects GET]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}

/** Pro-only project save. Amounts/costs are inputs; no provider or price is trusted here. */
export async function POST(request: Request) {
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
    const project = await db.productionProject.create({
      data: { userId: gate.userId, title: parsed.data.title, scenarios: parsed.data.scenarios },
      select: { id: true, title: true, scenarios: true, createdAt: true, updatedAt: true },
    });
    return privateJson({ project }, 201);
  } catch (error) {
    logError("[api/me/production-projects POST]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}
