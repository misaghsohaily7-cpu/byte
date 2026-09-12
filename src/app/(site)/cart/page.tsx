import type { Metadata } from "next";
import { UI } from "@/data";
import { CartScreen } from "@/screens/cart-screen";

/**
 * /cart — P1 guest cart shell (FA-first metadata like /favorites). The cart
 * itself is personal (localStorage only, orders are 3B), so the server
 * renders metadata + the client screen hydrates the shelf inside.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.cart as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "سبد خرید",
    description,
    alternates: { canonical: "/cart" },
    openGraph: { title: "سبد خرید | BYTE", description, url: "/cart" },
  };
}

export default function CartPage() {
  return <CartScreen />;
}
