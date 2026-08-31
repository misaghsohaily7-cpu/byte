"use client";

/**
 * AccountSync — invisible shell service (C5-2).
 * Runs the one-time sign-in merge for MY_FORMULAS.DAT (favorites run their
 * own merge inside FavoritesProvider). Renders nothing; fails soft (the
 * once-flag clears so the next mount retries).
 */

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { migrateFormulasOnce } from "@/hooks/use-my-formulas";

export function AccountSync() {
  const { data: session, status } = useSession();
  const userId = status === "authenticated" ? session?.user?.id ?? null : null;
  const ranFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || ranFor.current === userId) return;
    ranFor.current = userId;
    migrateFormulasOnce(userId).catch(() => {
      if (ranFor.current === userId) ranFor.current = null;
    });
  }, [userId]);

  return null;
}
