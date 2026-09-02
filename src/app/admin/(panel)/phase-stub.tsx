import Link from "next/link";
import { Clock } from "lucide-react";

/**
 * Phase stub for R4b/R4c destinations (R4a) — quick actions and nav point
 * here so NOTHING 404s, while being honest that the real editor ships with
 * the named phase. Reached from the running app = reachable, no dead ends.
 */
export function PhaseStub({ title, phase }: { title: string; phase: string }) {
  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">{title}</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          admin surface · placeholder
        </p>
      </div>
      <div className="border-2 border-ink bg-surface p-6 shadow-hard">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-crust" aria-hidden />
          <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest">
            {phase}
          </span>
        </div>
        <p className="font-mono text-xs leading-relaxed text-ink-soft">
          The <strong className="text-ink">{title}</strong> manager + editor land
          in {phase}. This stub keeps every R4a link alive in the meantime — no
          dead ends, no fake UI.
        </p>
        <Link
          href="/admin"
          className="mt-4 inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
        >
          ← Dashboard
        </Link>
      </div>
    </div>
  );
}
