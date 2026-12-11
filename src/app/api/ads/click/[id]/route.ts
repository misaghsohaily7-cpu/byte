import { NextResponse } from "next/server";
import { recordAdClick } from "@/lib/repositories/ads";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let targetUrl: string | null = null;
  try {
    targetUrl = await recordAdClick(id);
  } catch (error) {
    console.error("[api/ads/click GET]", error);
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
