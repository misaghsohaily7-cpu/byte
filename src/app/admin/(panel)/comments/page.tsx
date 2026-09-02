import type { Metadata } from "next";
import { CommentsClient } from "./comments-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Comments",
  robots: { index: false, follow: false },
};

export default function AdminCommentsPage() {
  return <CommentsClient />;
}
