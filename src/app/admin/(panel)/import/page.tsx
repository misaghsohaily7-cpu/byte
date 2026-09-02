import type { Metadata } from "next";
import { ImportClient } from "./import-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Import JSON",
  robots: { index: false, follow: false },
};

export default function AdminImportPage() {
  return <ImportClient />;
}
