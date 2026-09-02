import type { Metadata } from "next";
import { MediaClient } from "./media-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Media",
  robots: { index: false, follow: false },
};

export default function AdminMediaPage() {
  return <MediaClient />;
}
