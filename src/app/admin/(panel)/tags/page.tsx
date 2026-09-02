import type { Metadata } from "next";
import { TagsClient } from "./tags-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Tags",
  robots: { index: false, follow: false },
};

export default function AdminTagsPage() {
  return <TagsClient />;
}
