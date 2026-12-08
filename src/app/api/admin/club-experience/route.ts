import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { clubExperienceSchema, getClubExperience, saveClubExperience } from "@/lib/club-experience";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const experience = await getClubExperience();
  return NextResponse.json({ experience }, { headers: { "Cache-Control": "no-store" } });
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

  const parsed = clubExperienceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const experience = await saveClubExperience(parsed.data);
  revalidateContent();
  return NextResponse.json({ experience });
}
