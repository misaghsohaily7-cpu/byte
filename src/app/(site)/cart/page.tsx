import type { Metadata } from "next";
import { UI } from "@/data";
import { CartScreen } from "@/screens/cart-screen";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.cart as Record<string, string>;
  return buildPageMetadata({
    title: "سبد خرید",
    description: ui.sub_fa ?? ui.sub_en,
    canonical: "/cart",
    noIndex: true,
    follow: true,
  });
}

export default function CartPage() {
  return <CartScreen />;
}
