import type { Metadata } from "next";
import Link from "next/link";
import { Handshake } from "lucide-react";
import { getApprovedPartners } from "@/data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "همکاران بایت — Partners",
  description: "برندهای همکار بایت — B2B partner directory.",
  alternates: { canonical: "/partners" },
};

/**
 * /partners (PHASE 3A) — public partner directory, approved partners only.
 * Retro card grid mirroring the /writers profile convention; ISR 60s.
 */
export default async function PartnersIndexPage() {
  const partners = await getApprovedPartners();

  return (
    <div className="flex flex-1 flex-col">
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// PARTNER.DIR"}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
            همکاران بایت <span className="font-mono text-sm font-bold uppercase tracking-widest text-ink-soft">· partners</span>
          </h1>
          <p dir="rtl" className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
            برندهایی که در کنار بایت محصول و دستور تخصصی عرضه می‌کنند — همه همکاران این فهرست از تیم محتوا تأیید شده‌اند.
          </p>
        </div>
      </section>

      <section aria-label="partner list" className="flex-1 bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          {partners.length === 0 ? (
            <div className="border-2 border-dashed border-line bg-surface p-10 text-center">
              <Handshake className="mx-auto h-8 w-8 text-ink-soft" aria-hidden />
              <p className="mt-3 font-mono text-xs uppercase tracking-widest text-ink-soft">
                no approved partners yet — به‌زودی
              </p>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map((p) => (
                <Link
                  key={p.slug}
                  href={`/partners/${p.slug}`}
                  className="group flex min-w-0 flex-col border-2 border-ink bg-surface p-5 shadow-hard hover-lift"
                >
                  <div className="flex items-center gap-3">
                    {p.logo ? (
                      <img src={p.logo} alt={p.name} className="h-14 w-14 shrink-0 border-2 border-ink object-cover" />
                    ) : (
                      <span
                        aria-hidden
                        className="flex h-14 w-14 shrink-0 items-center justify-center border-2 border-ink bg-cream font-display text-2xl font-bold"
                      >
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h2 dir="auto" className="truncate font-display text-lg font-bold">{p.name}</h2>
                      {p.trusted && (
                        <span className="mt-0.5 inline-block border-2 border-ink bg-mustard px-1.5 py-px font-mono text-[9px] font-bold uppercase">
                          trusted
                        </span>
                      )}
                    </div>
                  </div>
                  <p dir="rtl" className="mt-3 line-clamp-2 text-sm leading-6 text-ink-soft">{p.bio_fa ?? "—"}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.verticals.map((id) => (
                      <span key={id} className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-ink-soft">
                        {id}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
