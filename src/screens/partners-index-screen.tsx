"use client";

import Link from "next/link";
import { Handshake } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";

type PublicPartnerCard = {
  name: string;
  slug: string;
  bio_fa: string | null;
  bio_en: string | null;
  logo?: string;
  verticals: string[];
  trusted?: boolean;
};

export function PartnersIndexScreen({ partners }: { partners: PublicPartnerCard[] }) {
  const { isFa } = useLanguage();
  const { getVertical } = useContent();

  return (
    <div className="flex flex-1 flex-col">
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE · PARTNERS</p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{isFa ? "همکاران بایت" : "BYTE partners"}</h1>
          <p dir={isFa ? "rtl" : "ltr"} className="mt-3 max-w-[65ch] text-base leading-8 text-ink-soft">
            {isFa
              ? "کسب‌وکارها و برندهایی که همکاری آن‌ها برای نمایش عمومی در بایت تأیید شده است. نشان «مورداعتماد» انتخاب جداگانهٔ بایت است و به‌معنای گواهی تخصص یا احراز هویت شخصی نیست."
              : "Businesses approved for public listings on BYTE. The BYTE-trusted mark is a separate editorial designation, not a professional credential or personal identity verification."}
          </p>
        </div>
      </section>

      <section aria-label={isFa ? "فهرست همکاران" : "Partner directory"} className="flex-1 bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          {partners.length === 0 ? (
            <Surface variant="dashed" className="p-8 text-center sm:p-10">
              <Handshake className="mx-auto h-8 w-8 text-ink-soft" aria-hidden />
              <p className="mt-3 font-display text-lg font-bold">{isFa ? "فعلاً همکار عمومی نداریم" : "No public partners yet"}</p>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "وقتی همکاری برای نمایش عمومی تأیید شود، اینجا می‌بینید." : "Approved public partner profiles will appear here."}</p>
              <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-mono text-xs font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "بازگشت به خانه" : "Back to home"}</Link>
            </Surface>
          ) : (
            <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map((partner) => {
                const bio = (isFa ? partner.bio_fa : partner.bio_en) || (isFa ? partner.bio_en : partner.bio_fa);
                const verticals = partner.verticals.map((id) => getVertical(id)).filter((vertical) => vertical != null);
                return (
                  <Link key={partner.slug} href={`/partners/${partner.slug}`} className="hover-lift group flex min-w-0 flex-col surface-raised p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">
                    <div className="flex items-center gap-3">
                      {partner.logo ? (
                        <img src={partner.logo} alt="" width={56} height={56} loading="lazy" decoding="async" className="h-14 w-14 shrink-0 rounded-base border-2 border-border object-cover" />
                      ) : (
                        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-base border-2 border-border bg-cream font-display text-2xl font-bold">{partner.name.slice(0, 1).toUpperCase()}</span>
                      )}
                      <div className="min-w-0">
                        <h2 dir="auto" className="break-words font-display text-lg font-bold">{partner.name}</h2>
                        {partner.trusted && <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-1">{isFa ? "مورداعتماد BYTE" : "BYTE-trusted"}</Badge>}
                      </div>
                    </div>
                    {bio && <p dir={isFa ? "rtl" : "ltr"} className="mt-4 line-clamp-3 text-sm leading-6 text-ink-soft">{bio}</p>}
                    {verticals.length > 0 && <div className="mt-auto flex flex-wrap gap-1.5 pt-4">{verticals.map((vertical) => <Badge key={vertical.id} variant="muted" size="sm" dir={isFa ? "rtl" : "ltr"} className="bg-cream font-body font-semibold text-ink-soft">{isFa ? vertical.name_fa : vertical.name_en}</Badge>)}</div>}
                    <span className="mt-4 inline-flex min-h-10 items-center font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep underline underline-offset-4">{isFa ? "دیدن پروفایل" : "View profile"}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
