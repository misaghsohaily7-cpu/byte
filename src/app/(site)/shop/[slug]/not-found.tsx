import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "محصول پیدا نشد" };

export default function ShopProductNotFound() {
  return (
    <ContentNotFound
      messageFa="این محصول پیدا نشد"
      messageEn="This product could not be found."
      backHref="/shop"
      backLabelFa="بازگشت به فروشگاه"
      backLabelEn="Back to products"
    />
  );
}
