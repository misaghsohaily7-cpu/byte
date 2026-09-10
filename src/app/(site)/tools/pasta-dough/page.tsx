import type { Metadata } from "next";
import { PastaDoughTool } from "./pasta-dough-client";

/**
 * /tools/pasta-dough — T3 pasta dough calculator (ported from the proven
 * WP shortcode; pure client math, no DB). Static shell; bilingual metadata
 * here, the interactive calculator is the client component.
 */
export const metadata: Metadata = {
  title: "محاسبه‌گر خمیر پاستا | BYTE Pasta Dough Calculator",
  description:
    "نسبت‌های ۱۱ خمیر پاستا را به گرم تبدیل کنید — بر پایه‌ی نفر، با تبدیل گرم/اونس و رسید چاپی. Convert pasta dough ratios to grams: 11 dough types, per-serving math, g/oz conversion, printable receipt.",
  alternates: { canonical: "/tools/pasta-dough" },
  openGraph: {
    title: "محاسبه‌گر خمیر پاستا | BYTE Pasta Dough Calculator",
    description: "نسبت‌های خمیر پاستا به گرم — بر پایه‌ی نفر و با رسید چاپی.",
    url: "/tools/pasta-dough",
  },
};

export default function PastaDoughPage() {
  return <PastaDoughTool />;
}
