import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { assistantConfigSchema, getAssistantConfig, saveAssistantConfig } from "@/lib/assistant/config";
import { getAssistantUsageTodayAsync } from "@/lib/assistant/engine";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const [config, usageToday] = await Promise.all([
    getAssistantConfig(),
    getAssistantUsageTodayAsync(),
  ]);
  return NextResponse.json(
    {
      config,
      providerStatus: {
        geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        openaiKeyConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      },
      usageToday,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = assistantConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const config = await saveAssistantConfig(parsed.data);
  revalidateContent();
  return NextResponse.json({ config });
}
