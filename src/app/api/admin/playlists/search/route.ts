import { NextResponse } from "next/server";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { searchAdminPlaylistContent } from "@/lib/repositories/playlists";
import { isAdminRole, isPanelRole } from "@/lib/repositories/users";

export async function GET(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!isPanelRole(guard.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  if (type !== "recipe" && type !== "article" && type !== "product") {
    return NextResponse.json({ error: "invalid_type" }, { status: 400 });
  }
  try {
    const result = await searchAdminPlaylistContent({
      type,
      query: params.get("q") ?? "",
      page: Number(params.get("page") ?? 1),
      pageSize: Number(params.get("pageSize") ?? 20),
      actorId: guard.userId,
      isAdmin: isAdminRole(guard.role),
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/playlists/search GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
