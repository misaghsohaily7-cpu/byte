import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { playlistWriteSchema } from "@/lib/playlists";
import { deleteAdminPlaylist, updateAdminPlaylist } from "@/lib/repositories/playlists";
import { revalidateContent } from "@/lib/revalidate-content";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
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
    await updateAdminPlaylist(id, parsed.data);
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
    if (code === "P2002") return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    if (code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    console.error("[api/admin/playlists PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  try {
    await deleteAdminPlaylist(id);
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error("[api/admin/playlists DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
