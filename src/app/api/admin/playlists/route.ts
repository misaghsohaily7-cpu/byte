import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { playlistWriteSchema } from "@/lib/playlists";
import {
  createAdminPlaylist,
  getAdminPlaylistSetup,
} from "@/lib/repositories/playlists";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  try {
    return NextResponse.json(await getAdminPlaylistSetup(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/playlists GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = playlistWriteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  try {
    const created = await createAdminPlaylist(parsed.data);
    revalidateContent();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "content_missing") {
      return NextResponse.json({ error: "content_missing" }, { status: 400 });
    }
    if ((error as Error).message === "unpublished_item") {
      return NextResponse.json({ error: "unpublished_item" }, { status: 400 });
    }
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/playlists POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
