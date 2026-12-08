import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireLiveMe } from "@/lib/me-guard";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const updateSmsPreferencesSchema = z.object({
  smsOptOut: z.boolean(),
});

export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;

  const user = await db.user.findUnique({
    where: { id: gate.userId },
    select: { smsOptOut: true },
  });

  return NextResponse.json(
    { smsOptOut: Boolean(user?.smsOptOut) },
    { headers: PRIVATE_NO_STORE },
  );
}

export async function PATCH(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;

  const body = await request.json().catch(() => null);
  const parsed = updateSmsPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input" },
      { status: 400, headers: PRIVATE_NO_STORE },
    );
  }

  const updated = await db.user.update({
    where: { id: gate.userId },
    data: { smsOptOut: parsed.data.smsOptOut },
    select: { smsOptOut: true },
  });

  return NextResponse.json(
    { ok: true, smsOptOut: updated.smsOptOut },
    { headers: PRIVATE_NO_STORE },
  );
}
