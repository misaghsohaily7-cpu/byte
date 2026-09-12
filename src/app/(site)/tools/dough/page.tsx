import { redirect } from "next/navigation";

/**
 * /tools/dough — MOVED (MEGA P3): the old DOUGH.CALC screen folded into the
 * registry-driven /tools/bread-scaler engine (the ?v=<recipe>/<variation>
 * deep-link contract survives — the query is forwarded and the engine
 * pre-selects the matching recipe + variation). Server redirect = 307.
 */
export const dynamic = "force-dynamic";

export default async function OldDoughPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  const { v } = await searchParams;
  redirect(v ? `/tools/bread-scaler?v=${encodeURIComponent(v)}` : "/tools/bread-scaler");
}
