import Link from "next/link";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";

/**
 * ContentNotFound (R4c-1) — the DESIGNED not-found screen, now rendered by
 * per-route not-found.tsx boundaries so unknown slugs answer a REAL 404
 * status while keeping the exact retro look (CRUMB + ERR + back button).
 * Same DOM as the screens' internal !data branches used to render.
 */
export function ContentNotFound({
  message,
  errCode,
  backHref,
  backLabel,
}: {
  message: string;
  errCode: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
      <PixelCrumb size={120} />
      <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{message}</h1>
      <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">{errCode}</p>
      <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
        <Link href={backHref}>{backLabel}</Link>
      </RetroButton>
    </div>
  );
}
