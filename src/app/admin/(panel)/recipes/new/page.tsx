import type { Metadata } from "next";
import { NewRecipeForm } from "./new-recipe-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — New recipe",
  robots: { index: false, follow: false },
};

export default function NewRecipePage() {
  return <NewRecipeForm />;
}
