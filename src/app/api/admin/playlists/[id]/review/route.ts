import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { discardPendingPlaylistDraft } from "@/lib/repositories/playlists";
import { revalidateContent } from "@/lib/revalidate-content";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  try {
    await discardPendingPlaylistDraft(id);
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    console.error("[api/admin/playlists/:id/review DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
