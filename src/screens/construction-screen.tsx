"use client";

/**
 * /404 — app/not-found.tsx & (site)/not-found.tsx body.
 * Delegates to the unified ContentNotFound card so root 404, (site) 404,
 * and every per-entity 404 boundary share one consistent design language.
 */

import { UI } from "@/data/client";
import { ContentNotFound } from "@/components/layout/content-not-found";

export function ConstructionScreen({ embedded = false }: { embedded?: boolean }) {
  const c = UI.construction as Record<string, string>;

  return (
    <ContentNotFound
      messageFa={c.title_fa ?? "این صفحه پیدا نشد"}
      messageEn={c.title_en ?? "Page not found"}
      descriptionFa={c.text_fa}
      descriptionEn={c.text_en}
      badgeFa={`۴۰۴ · ${c.badge ?? "صفحه پیدا نشد"}`}
      badgeEn={`404 · ${c.badge ?? "NOT FOUND"}`}
      backHref="/"
      backLabelFa={c.back_fa ?? "بازگشت به خانه"}
      backLabelEn={c.back_en ?? "Back home"}
      embedded={embedded}
    />
  );
}
