"use client";

/**
 * T1 — public rich-content blocks for recipe screens. ONE component, all
 * sections graceful: a section renders ONLY when its data exists, so legacy
 * recipes (no new fields) keep byte-identical output.
 *   - Time chip row (PREP/COOK/REST/TOTAL — mono, non-null only)
 *   - VIDEO TUTORIAL button (videoUrl, target blank)
 *   - WHY IT WORKS (bilingual)
 *   - SAFETY NOTE (dashed red-ish border + warning icon)
 *   - CARE.SYS (Storage/Reheat/Freeze bilingual blocks)
 *   - SCHEDULE (vertical retro timeline, numbered, border-l-2)
 *   - FAQ (details/summary accordion, no JS state needed)
 *   R1/P3 — TROUBLESHOOT (problem→cause→fix rows) · TEMP GUIDE (mono
 *   chips) · SWAP.SYS (substitutions) · BREW.PARAMS · SERVE.PARAMS.
 */

import { TriangleAlert, Youtube } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { SpecBadge } from "@/components/retro/spec-badge";
import type { RecipeFamily } from "@/data/types";

export function RecipeRichContent({ recipe }: { recipe: RecipeFamily }) {
  const { isFa } = useLanguage();
  const why = isFa ? recipe.why_works_fa : recipe.why_works_en;
  const safety = isFa ? recipe.safety_fa : recipe.safety_en;
  const hasTimes =
    recipe.rest_min != null || recipe.video_url != null;

  return (
    <div className="space-y-10">
      {/* ---- time chips + video (only when T1 data exists) ---- */}
      {hasTimes && (
        <div className="flex flex-wrap items-center gap-2">
          <SpecBadge label={isFa ? "آماده‌سازی" : "PREP"} value={`${recipe.prep_min}′`} />
          <SpecBadge label={isFa ? "پخت" : "COOK"} value={`${recipe.cook_min}′`} />
          {recipe.rest_min != null && (
            <SpecBadge label={isFa ? "استراحت" : "REST"} value={`${recipe.rest_min}′`} />
          )}
          <SpecBadge
            label={isFa ? "مجموع" : "TOTAL"}
            value={`${recipe.prep_min + recipe.cook_min + (recipe.rest_min ?? 0)}′`}
          />
          {recipe.video_url && (
            <a
              href={recipe.video_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-2 border-2 border-ink bg-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              <Youtube className="h-4 w-4" aria-hidden />
              {isFa ? "ویدیوی آموزشی" : "VIDEO TUTORIAL"}
            </a>
          )}
        </div>
      )}

      {/* ---- why it works ---- */}
      {why && (
        <section aria-label="why it works" className="border-2 border-ink bg-surface p-[var(--sp-5)] shadow-hard">
          <p className="font-pixel text-[9px] leading-relaxed text-ink">WHY.IT.WORKS</p>
          <h3 className="mt-1 font-display text-lg font-bold">
            {isFa ? "چرا این دستور جواب می‌دهد" : "Why it works"}
          </h3>
          <p dir={isFa ? "rtl" : "ltr"} className="measure-body mt-3 whitespace-pre-line leading-7 text-ink-soft">
            {why}
          </p>
        </section>
      )}

      {/* ---- safety note (dashed warning box) ---- */}
      {safety && (
        <aside
          role="note"
          aria-label="safety note"
          className="flex gap-3 border-2 border-dashed border-brand bg-brand/5 p-4"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
              {isFa ? "نکته ایمنی" : "SAFETY NOTE"}
            </p>
            <p dir={isFa ? "rtl" : "ltr"} className="measure-body mt-1 whitespace-pre-line text-sm leading-6 text-ink">
              {safety}
            </p>
          </div>
        </aside>
      )}

      {/* ---- care blocks ---- */}
      {recipe.care && (
        <section aria-label="care" className="grid gap-4 md:grid-cols-3">
          {(
            [
              ["STORAGE", "نگهداری", recipe.care.storage_fa, recipe.care.storage_en],
              ["REHEAT", "گرم کردن مجدد", recipe.care.reheat_fa, recipe.care.reheat_en],
              ["FREEZE", "فریز", recipe.care.freeze_fa, recipe.care.freeze_en],
            ] as const
          )
            .filter(([, , fa, en]) => !!(isFa ? fa : en))
            .map(([label, labelFa, fa, en]) => (
              <div key={label} className="border-2 border-ink bg-cream p-[var(--sp-4)] shadow-hard-sm">
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                  {isFa ? labelFa : label}
                </p>
                <p dir={isFa ? "rtl" : "ltr"} className="measure-body mt-2 whitespace-pre-line text-sm leading-6 text-ink-soft">
                  {isFa ? fa : en}
                </p>
              </div>
            ))}
        </section>
      )}

      {/* ---- schedule timeline ---- */}
      {recipe.schedule && recipe.schedule.length > 0 && (
        <section aria-label="schedule">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// SCHEDULE.SYS"}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            {isFa ? "زمان‌بندی" : "Schedule"}
          </h3>
          <ol className="mt-5 space-y-0 border-l-2 border-ink ps-6">
            {recipe.schedule.map((step, i) => (
              <li key={i} className="relative pb-6 last:pb-0">
                <span
                  aria-hidden
                  className="absolute -start-[31px] top-0 flex h-5 w-5 items-center justify-center border-2 border-ink bg-mustard font-mono text-[9px] font-bold text-ink"
                >
                  {i + 1}
                </span>
                <p dir={isFa ? "rtl" : "ltr"} className="font-display font-bold leading-7">
                  {isFa ? step.title_fa : step.title_en}
                </p>
                {(isFa ? step.desc_fa : step.desc_en) && (
                  <p dir={isFa ? "rtl" : "ltr"} className="measure-body mt-1 whitespace-pre-line text-sm leading-6 text-ink-soft">
                    {isFa ? step.desc_fa : step.desc_en}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ---- FAQ accordion (details/summary — works without JS) ---- */}
      {recipe.faq && recipe.faq.length > 0 && (
        <section aria-label="faq">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// FAQ.SYS"}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            {isFa ? "پرسش‌های پرتکرار" : "FAQ"}
          </h3>
          <div className="mt-5 space-y-2">
            {recipe.faq.map((row, i) => {
              const q = (isFa ? row.q_fa : row.q_en) || row.q_en || row.q_fa;
              const a = (isFa ? row.a_fa : row.a_en) || row.a_en || row.a_fa;
              return (
                <details
                  key={i}
                  className="group border-2 border-ink bg-surface shadow-hard-sm open:bg-cream"
                >
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider">
                    <span dir={isFa ? "rtl" : "ltr"} className="min-w-0 flex-1">{q}</span>
                    <span aria-hidden className="shrink-0 font-mono text-brand transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p dir={isFa ? "rtl" : "ltr"} className="measure-body whitespace-pre-line border-t-2 border-dashed border-line px-4 py-3 text-sm leading-7 text-ink-soft">
                    {a}
                  </p>
                </details>
              );
            })}
          </div>
        </section>
      )}

      {/* ---- R1/P3 — TROUBLESHOOT: retro problem → cause → fix rows ---- */}
      {recipe.troubleshooting && recipe.troubleshooting.length > 0 && (
        <section aria-label="troubleshooting">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// TROUBLESHOOT.SYS"}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            {isFa ? "عیب‌یابی" : "Troubleshooting"}
          </h3>
          <div className="mt-5 space-y-3">
            {recipe.troubleshooting.map((row, i) => {
              const problem = (isFa ? row.problem_fa : row.problem_en) || row.problem_en || row.problem_fa;
              const cause = (isFa ? row.cause_fa : row.cause_en) || row.cause_en || row.cause_fa;
              const fix = (isFa ? row.fix_fa : row.fix_en) || row.fix_en || row.fix_fa;
              return (
                <div key={i} className="border-2 border-ink bg-surface shadow-hard-sm break-inside-avoid">
                  <p dir={isFa ? "rtl" : "ltr"} className="border-b-2 border-ink bg-cream px-4 py-2 font-display text-sm font-bold">
                    <span className="me-2 font-mono text-[10px] uppercase tracking-widest text-brand-deep">
                      {isFa ? "مشکل" : "PROBLEM"}
                    </span>
                    {problem}
                  </p>
                  <dl className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-2">
                    {cause && (
                      <div>
                        <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                          {isFa ? "علت" : "CAUSE"}
                        </dt>
                        <dd dir={isFa ? "rtl" : "ltr"} className="mt-0.5 whitespace-pre-line text-sm leading-6 text-ink">
                          {cause}
                        </dd>
                      </div>
                    )}
                    {fix && (
                      <div>
                        <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                          {isFa ? "راه‌حل" : "FIX"}
                        </dt>
                        <dd dir={isFa ? "rtl" : "ltr"} className="mt-0.5 whitespace-pre-line text-sm leading-6 text-ink">
                          {fix}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ---- R1/P3 — TEMP GUIDE: mono chips (stage + temp) ---- */}
      {recipe.temp_guide && recipe.temp_guide.length > 0 && (
        <section aria-label="temperature guide">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// TEMP.GUIDE"}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            {isFa ? "راهنمای دما" : "Temperature Guide"}
          </h3>
          <ul className="mt-4 flex flex-wrap gap-2">
            {recipe.temp_guide.map((row, i) => {
              const stage = (isFa ? row.stage_fa : row.stage_en) || row.stage_en || row.stage_fa;
              const note = (isFa ? row.note_fa : row.note_en) || row.note_en || row.note_fa;
              return (
                <li key={i} className="border-2 border-ink bg-surface px-3 py-1.5 shadow-hard-sm break-inside-avoid">
                  <span dir={isFa ? "rtl" : "ltr"} className="font-mono text-[11px] font-bold uppercase tracking-wider">
                    {stage}
                  </span>
                  {row.temp && (
                    <span dir="ltr" className="ms-2 font-mono text-[11px] font-bold text-brand-deep">
                      {row.temp}
                    </span>
                  )}
                  {note && (
                    <span dir={isFa ? "rtl" : "ltr"} className="ms-2 font-mono text-[10px] text-ink-soft">
                      {note}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ---- R1/P3 — SUBSTITUTIONS: swap list ---- */}
      {recipe.substitutions && recipe.substitutions.length > 0 && (
        <section aria-label="substitutions">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// SWAP.SYS"}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            {isFa ? "جایگزین‌ها" : "Substitutions"}
          </h3>
          <ul className="mt-4 divide-y-2 divide-dashed divide-line border-2 border-ink bg-surface shadow-hard-sm">
            {recipe.substitutions.map((row, i) => {
              const ing = (isFa ? row.ingredient_fa : row.ingredient_en) || row.ingredient_en || row.ingredient_fa;
              const sub = (isFa ? row.substitute_fa : row.substitute_en) || row.substitute_en || row.substitute_fa;
              const ratio = (isFa ? row.ratio_fa : row.ratio_en) || row.ratio_en || row.ratio_fa;
              const note = isFa ? row.note_fa : row.note_en;
              return (
                <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 break-inside-avoid">
                  <span dir={isFa ? "rtl" : "ltr"} className="text-sm font-bold">{ing}</span>
                  <span aria-hidden className="font-mono text-brand-deep">→</span>
                  <span dir={isFa ? "rtl" : "ltr"} className="text-sm">{sub}</span>
                  {ratio && (
                    <span dir={isFa ? "rtl" : "ltr"} className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                      {ratio}
                    </span>
                  )}
                  {note && (
                    <span dir={isFa ? "rtl" : "ltr"} className="w-full text-xs leading-5 text-ink-soft">{note}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ---- R1/P3 — BREW PARAMS (coffee) ---- */}
      {recipe.brew_params && (
        <section
          aria-label="brew params"
          className="border-2 border-ink bg-cream p-[var(--sp-5)] shadow-hard break-inside-avoid"
        >
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// BREW.PARAMS"}
          </p>
          <h3 className="mt-1 font-display text-lg font-bold">
            {isFa ? "پارامترهای دم‌آوری" : "Brew Parameters"}
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recipe.brew_params.temp_c != null && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "دما" : "TEMP"}</dt>
                <dd dir="ltr" className="font-mono text-lg font-bold">{recipe.brew_params.temp_c}°C</dd>
              </div>
            )}
            {recipe.brew_params.time_min != null && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "زمان" : "TIME"}</dt>
                <dd dir="ltr" className="font-mono text-lg font-bold">{recipe.brew_params.time_min}′</dd>
              </div>
            )}
            {(isFa ? recipe.brew_params.grind_fa : recipe.brew_params.grind_en) && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "آسیاب" : "GRIND"}</dt>
                <dd dir={isFa ? "rtl" : "ltr"} className="text-sm font-bold">
                  {isFa ? recipe.brew_params.grind_fa : recipe.brew_params.grind_en}
                </dd>
              </div>
            )}
            {recipe.brew_params.ratio_label && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "نسبت" : "RATIO"}</dt>
                <dd dir="ltr" className="font-mono text-lg font-bold">{recipe.brew_params.ratio_label}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {/* ---- R1/P3 — SERVE PARAMS (drinks) ---- */}
      {recipe.serve_params && (
        <section
          aria-label="serve params"
          className="border-2 border-ink bg-cream p-[var(--sp-5)] shadow-hard break-inside-avoid"
        >
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {"// SERVE.PARAMS"}
          </p>
          <h3 className="mt-1 font-display text-lg font-bold">
            {isFa ? "نحوه سرو" : "Serve Parameters"}
          </h3>
          <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
            {(isFa ? recipe.serve_params.glass_fa : recipe.serve_params.glass_en) && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "لیوان" : "GLASS"}</dt>
                <dd dir={isFa ? "rtl" : "ltr"} className="text-sm font-bold">
                  {isFa ? recipe.serve_params.glass_fa : recipe.serve_params.glass_en}
                </dd>
              </div>
            )}
            {recipe.serve_params.ice && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "یخ" : "ICE"}</dt>
                <dd className="font-mono text-sm font-bold text-brand-deep">✓</dd>
              </div>
            )}
            {recipe.serve_params.serve_temp && (
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{isFa ? "دمای سرو" : "SERVE"}</dt>
                <dd dir={isFa ? "rtl" : "ltr"} className="font-mono text-sm font-bold uppercase">
                  {isFa
                    ? { hot: "گرم", cold: "سرد", iced: "با یخ" }[recipe.serve_params.serve_temp]
                    : recipe.serve_params.serve_temp}
                </dd>
              </div>
            )}
            {(isFa ? recipe.serve_params.note_fa : recipe.serve_params.note_en) && (
              <div className="w-full">
                <p dir={isFa ? "rtl" : "ltr"} className="measure-body whitespace-pre-line text-sm leading-6 text-ink-soft">
                  {isFa ? recipe.serve_params.note_fa : recipe.serve_params.note_en}
                </p>
              </div>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
