"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useContent } from "@/data/client";

/**
 * Global terminal reflexes (R2 — moved out of the old HashRouter shell):
 *   "/" → jump to search · "R" → throw the dice (random variation).
 * Both use the PHYSICAL key (e.code) so they work on Persian keyboard
 * layouts too, and are ignored while typing in inputs/textareas/
 * contenteditables or with modifiers held (no Cmd+R ambush).
 */
export function KeyShortcuts() {
  const { getRandomVariation } = useContent();
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        router.push("/search");
      } else if (e.code === "KeyR") {
        e.preventDefault();
        const pick = getRandomVariation();
        if (!pick) return; // empty snapshot — nothing to jump to yet
        router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, getRandomVariation]);
  return null;
}
