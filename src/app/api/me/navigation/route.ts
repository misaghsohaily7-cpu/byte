import { NextResponse } from "next/server";
import { resolveAccount } from "@/lib/account";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Minimal live role view used by the public navigation after hydration. */
export async function GET() {
  const account = await resolveAccount();
  if (!account) {
    return NextResponse.json({ error: "unauthorized" }, {
      status: 401,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  }
  return NextResponse.json(account, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
