import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { revalidateContent } from "@/lib/revalidate-content";
import { getSmsAuthConfig, saveSmsAuthConfig, smsAuthConfigSchema } from "@/lib/sms/config";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const config = await getSmsAuthConfig();
  return NextResponse.json({
    config,
    smsKeyConfigured: Boolean(process.env.SMS_API_KEY?.trim()),
    googleConfigured: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
    ),
  });
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await request.json().catch(() => null);
  const parsed = smsAuthConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_sms_auth_config" }, { status: 400 });
  }

  const saved = await saveSmsAuthConfig(parsed.data);
  revalidateContent();
  revalidatePath("/login");
  revalidatePath("/register");
  return NextResponse.json({ config: saved });
}
