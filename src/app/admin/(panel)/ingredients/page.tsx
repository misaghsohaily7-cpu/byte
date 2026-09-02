import type { Metadata } from "next";
import { IngredientsClient } from "./ingredients-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Ingredients",
  robots: { index: false, follow: false },
};

export default function AdminIngredientsPage() {
  return <IngredientsClient />;
}
