"use client";

import { useEffect } from "react";
import { useLanguage } from "@/context/language-context";

interface PageMeta {
  titleFa: string;
  titleEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
}

/**
 * Client-side per-page SEO (hash routing cannot SSR meta tags):
 * sets document.title + meta[name=description] bilingually.
 * The layout template appends "| BYTE" visually via this hook itself.
 */
export function usePageMeta({ titleFa, titleEn, descriptionFa, descriptionEn }: PageMeta) {
  const { isFa } = useLanguage();

  useEffect(() => {
    const title = `${isFa ? titleFa : titleEn} | BYTE`;
    document.title = title;

    // Hydration (and dev Fast Refresh) can re-assert the SSR-rendered <title>
    // right after effects run — re-apply ours on the next macrotask to win.
    const tid = window.setTimeout(() => {
      document.title = title;
    }, 0);

    const description = isFa ? descriptionFa : descriptionEn;
    if (description) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "description");
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", description);
    }

    return () => {
      window.clearTimeout(tid);
    };
  }, [isFa, titleFa, titleEn, descriptionFa, descriptionEn]);
}
