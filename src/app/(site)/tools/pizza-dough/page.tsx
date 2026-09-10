import type { Metadata } from "next";
import { PizzaDoughTool } from "./pizza-dough-client";

/**
 * /tools/pizza-dough — T3 pizza dough calculator (ported from the proven
 * WP shortcode; pure client math, no DB). Static shell; bilingual metadata
 * here, the interactive calculator is the client component.
 */
export const metadata: Metadata = {
  title: "محاسبه‌گر خمیر پیتزا | BYTE Pizza Dough Calculator",
  description:
    "درصد نان‌وای خمیر پیتزا را به گرم تبدیل کنید — ۱۱ فرمول آماده، تبدیل گرم/اونس و رسید چاپی. Convert pizza dough baker's percentages to grams: 11 presets, g/oz conversion, printable receipt.",
  alternates: { canonical: "/tools/pizza-dough" },
  openGraph: {
    title: "محاسبه‌گر خمیر پیتزا | BYTE Pizza Dough Calculator",
    description:
      "درصد نان‌وای خمیر پیتزا به گرم — ۱۱ فرمول آماده و تبدیل گرم/اونس.",
    url: "/tools/pizza-dough",
  },
};

export default function PizzaDoughPage() {
  return <PizzaDoughTool />;
}
