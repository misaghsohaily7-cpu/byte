import type { Metadata } from "next";
import { NewProductForm } from "./product-new-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — New product",
  robots: { index: false, follow: false },
};

export default function NewProductPage() {
  return <NewProductForm />;
}
