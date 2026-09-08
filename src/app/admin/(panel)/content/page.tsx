import type { Metadata } from "next";
import { listContentOverview } from "@/lib/repositories/content";
import { ContentClient } from "./content-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Content",
  robots: { index: false, follow: false },
};

/**
 * /admin/content (B1) — publish-state overview across recipes, articles
 * and products. VIEW is open to every panel role (the (panel) layout
 * admits admin/editor/staff); WRITES go through
 * POST /api/admin/content/publish which independently re-checks the live
 * panel role — the layout is UX, the API is the boundary.
 */
export default async function AdminContentPage() {
  const overview = await listContentOverview();
  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Content</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          publish state · one-click toggle · auto-revalidated
        </p>
      </div>
      <ContentClient initial={overview} />
    </div>
  );
}
