import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "محصول پیدا نشد" };

export default function ShopProductNotFound() {
  return (
    <ContentNotFound
      message="این محصول پیدا نشد"
      errCode="ERR_NO_PRODUCT"
      backHref="/shop"
      backLabel="بازگشت به قفسه"
    />
  );
}
