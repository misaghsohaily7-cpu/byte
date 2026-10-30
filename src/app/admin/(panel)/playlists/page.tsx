import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPanelViewer } from "@/lib/panel-viewer";
import { isAdminRole } from "@/lib/repositories/users";
import { getAdminPlaylistSetup } from "@/lib/repositories/playlists";
import { PlaylistsClient } from "./playlists-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Playlists",
  robots: { index: false, follow: false },
};

export default async function AdminPlaylistsPage() {
  const viewer = await getPanelViewer();
  if (!viewer || !["admin", "editor", "staff"].includes(viewer.role)) redirect("/admin");
  const isAdmin = isAdminRole(viewer.role);
  const initial = await getAdminPlaylistSetup(viewer.userId, isAdmin);
  return <PlaylistsClient initial={initial} canPublish={isAdmin} />;
}
