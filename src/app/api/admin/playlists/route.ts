import { NextResponse } from "next/server";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { isAdminRole, isPanelRole } from "@/lib/repositories/users";
import { playlistWriteSchema } from "@/lib/playlists";
import {
  createAdminPlaylist,
  getAdminPlaylistSetup,
} from "@/lib/repositories/playlists";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 10);
    const setup = await getAdminPlaylistSetup(guard.userId, isAdminRole(guard.role), page, pageSize);
    return NextResponse.json(setup, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/playlists GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = playlistWriteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  try {
    const isAdmin = isAdminRole(guard.role);
    const created = await createAdminPlaylist(isAdmin ? parsed.data : { ...parsed.data, published: false }, guard.userId, isAdmin);
    revalidateContent();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "content_missing") {
      return NextResponse.json({ error: "content_missing" }, { status: 400 });
    }
    if ((error as Error).message === "unpublished_item") {
      return NextResponse.json({ error: "unpublished_item" }, { status: 400 });
    }
    if ((error as Error).message === "admin_publish_required") {
      return NextResponse.json({ error: "admin_publish_required" }, { status: 403 });
    }
    if ((error as Error).message === "placement_missing") {
      return NextResponse.json({ error: "placement_missing" }, { status: 400 });
    }
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/playlists POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
