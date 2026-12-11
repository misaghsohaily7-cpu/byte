import { NextResponse } from "next/server";
import { recordSponsorClick } from "@/lib/repositories/sponsors";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let targetUrl: string | null = null;
  try {
    targetUrl = await recordSponsorClick(id);
  } catch (error) {
    console.error("[api/sponsors/click GET]", error);
  }

  if (!targetUrl) {
    return NextResponse.redirect(new URL("/", request.url), {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const destination = targetUrl.startsWith("/") ? new URL(targetUrl, request.url) : targetUrl;
  return NextResponse.redirect(destination, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}
