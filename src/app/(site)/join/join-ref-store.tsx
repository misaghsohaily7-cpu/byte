"use client";

import { useEffect } from "react";

import { persistReferralCode } from "@/lib/referral/ref-storage";

/** Stores the referral code in sessionStorage so it survives navigation to /register. */
export function JoinRefStore({ code }: { code: string }) {
  useEffect(() => {
    const store = typeof sessionStorage !== "undefined" ? sessionStorage : null;
    persistReferralCode(store, code);
  }, [code]);
  return null;
}
