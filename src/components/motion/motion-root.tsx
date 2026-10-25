"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startPageMotion } from "@/lib/page-motion";

/** Native hero and scroll animations are rewired after client navigation. */
export function MotionRoot() {
  const pathname = usePathname();
  useEffect(() => startPageMotion(), [pathname]);
  return null;
}
