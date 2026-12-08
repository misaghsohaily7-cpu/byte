import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { estimateSmsSegments, smsCampaignRequestSchema } from "@/lib/sms/campaigns";
import {
  appendSmsCampaignHistory,
  dispatchBatchSms,
  getSmsAudienceCounts,
  listSmsCampaignHistory,
  resolveSmsAudiencePhones,
} from "@/lib/sms/campaigns-repo";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { normalizeIranMobile } from "@/lib/sms/phone";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const [history, audienceCounts, smsConfig] = await Promise.all([
      listSmsCampaignHistory(),
      getSmsAudienceCounts(),
      getSmsAuthConfig(),
    ]);
    return NextResponse.json(
      {
        history,
        audienceCounts,
        smsKeyConfigured: Boolean(process.env.SMS_API_KEY?.trim()),
        provider: smsConfig.provider,
        senderNumber: smsConfig.senderNumber,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/admin/sms-campaigns GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = smsCampaignRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const { title, audience, message, customPhones, dryRun, testPhone } = parsed.data;
    const segmentEstimate = estimateSmsSegments(message);

    if (testPhone) {
      const normalized = normalizeIranMobile(testPhone);
      if (!normalized) {
        return NextResponse.json({ error: "invalid_input" }, { status: 400 });
      }
      const dispatch = await dispatchBatchSms({
        phones: [normalized],
        message,
      });
      if (!dispatch.ok) {
        return NextResponse.json({ error: dispatch.error }, { status: 502 });
      }
      return NextResponse.json({
        ok: true,
        isTest: true,
        mode: dispatch.mode,
        recipientCount: 1,
        sentCount: dispatch.sentCount,
        failedCount: dispatch.failedCount,
        segments: segmentEstimate,
      });
    }

    const phones = await resolveSmsAudiencePhones(audience, customPhones);
    if (dryRun) {
      return NextResponse.json({
        ok: true,
        mode: "dry_run",
        recipientCount: phones.length,
        sentCount: 0,
        failedCount: 0,
        segments: segmentEstimate,
      });
    }

    if (phones.length === 0) {
      return NextResponse.json({ error: "empty_audience" }, { status: 400 });
    }

    const dispatch = await dispatchBatchSms({ phones, message });
    if (!dispatch.ok) {
      return NextResponse.json({ error: dispatch.error }, { status: 502 });
    }

    const actor = await db.user.findUnique({
      where: { id: guard.userId },
      select: { email: true },
    });
    const actorEmail = actor?.email?.trim() || guard.userId;

    const entry = await appendSmsCampaignHistory({
      title,
      audience,
      messagePreview: message.slice(0, 120),
      recipientCount: phones.length,
      sentCount: dispatch.sentCount,
      failedCount: dispatch.failedCount,
      segments: segmentEstimate.segments,
      provider: dispatch.mode === "dry_run" ? "dev_simulated" : dispatch.mode,
      actorEmail,
    });

    return NextResponse.json({
      ok: true,
      mode: dispatch.mode,
      recipientCount: phones.length,
      sentCount: dispatch.sentCount,
      failedCount: dispatch.failedCount,
      segments: segmentEstimate,
      entry,
    });
  } catch (error) {
    console.error("[api/admin/sms-campaigns POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
