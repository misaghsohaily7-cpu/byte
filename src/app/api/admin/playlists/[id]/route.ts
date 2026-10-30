import { NextResponse } from "next/server";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { playlistWriteSchema } from "@/lib/playlists";
import { deleteAdminPlaylist, getAdminPlaylistById, updateAdminPlaylist } from "@/lib/repositories/playlists";
import { revalidateContent } from "@/lib/revalidate-content";
import { isAdminRole, isPanelRole } from "@/lib/repositories/users";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  try {
    const playlist = await getAdminPlaylistById(id, guard.userId, isAdminRole(guard.role));
    if (!playlist) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(playlist, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/playlists detail GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = playlistWriteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  try {
    await updateAdminPlaylist(id, isAdminRole(guard.role) ? parsed.data : { ...parsed.data, published: false }, guard.userId, isAdminRole(guard.role));
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if ((error as Error).message === "content_missing") {
      return NextResponse.json({ error: "content_missing" }, { status: 400 });
    }
    if ((error as Error).message === "unpublished_item") {
      return NextResponse.json({ error: "unpublished_item" }, { status: 400 });
    }
    if ((error as Error).message === "playlist_forbidden") return NextResponse.json({ error: "not_found" }, { status: 404 });
    if ((error as Error).message === "admin_publish_required") return NextResponse.json({ error: "admin_publish_required" }, { status: 403 });
    if ((error as Error).message === "placement_missing") return NextResponse.json({ error: "placement_missing" }, { status: 400 });
    if (code === "P2002") return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    if (code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    console.error("[api/admin/playlists PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  try {
    await deleteAdminPlaylist(id, guard.userId, isAdminRole(guard.role));
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as Error).message === "playlist_forbidden") return NextResponse.json({ error: "not_found" }, { status: 404 });
    if ((error as Error).message === "admin_required") return NextResponse.json({ error: "admin_required" }, { status: 403 });
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error("[api/admin/playlists DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
