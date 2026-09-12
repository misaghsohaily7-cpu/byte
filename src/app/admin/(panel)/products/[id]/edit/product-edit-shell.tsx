"use client";

/**
 * U — product UNIFIED editor. ONE URL (/admin/products/{slug}/edit), ONE
 * tab system (?tab=base|commerce|media|seo), ONE shell header (breadcrumb,
 * title, PUBLISH, save-status).
 *
 * The existing ProductEditClient mounts ONCE with `activeSection`; the
 * island keeps its own save button/API and unsaved edits survive tab
 * switches (single instance → no state reset).
 */

import { useState } from "react";
import { EditorShell, useEditorTab } from "@/components/admin/editor-shell";
import { ProductEditClient } from "./edit-client";

type ProductData = React.ComponentProps<typeof ProductEditClient>["product"];
type VerticalOption = React.ComponentProps<typeof ProductEditClient>["verticals"][number];
type TagOption = React.ComponentProps<typeof ProductEditClient>["tags"][number];

const TABS = [
  { key: "base", label: "BASE", descFa: "نام، معرفی کوتاه و دسته‌بندی", descEn: "Name, blurb & classification" },
  { key: "commerce", label: "COMMERCE", descFa: "قیمت، موجودی و SKU", descEn: "Price, stock & SKU" },
  { key: "media", label: "MEDIA", descFa: "تصاویر محصول", descEn: "Product gallery & images" },
  { key: "seo", label: "SEO", descFa: "عنوان و توضیح متا", descEn: "Meta title & description" },
] as const;

const TAB_KEYS: string[] = TABS.map((t) => t.key);

/* ?tab= → the island's activeSection */
const SECTION: Record<string, "BASE" | "COMMERCE" | "MEDIA" | "SEO"> = {
  base: "BASE",
  commerce: "COMMERCE",
  media: "MEDIA",
  seo: "SEO",
};

export function ProductEditShell({
  product,
  verticals,
  tags,
}: {
  product: ProductData;
  verticals: VerticalOption[];
  tags: TagOption[];
}) {
  const { active, setTab } = useEditorTab(TAB_KEYS, "base");
  const [dirty, setDirty] = useState(false);

  return (
    <EditorShell
      type="PRODUCT"
      slug={product.slug}
      titleFa={product.nameFa}
      tabs={TABS.map((t) => ({ ...t }))}
      activeTab={active}
      onTabChange={setTab}
      publish={{
        published: product.published,
        statusFa: product.statusFa,
        statusEn: product.statusEn,
      }}
      publishApi={`/api/admin/products/${product.id}/publish`}
      entityId={product.id}
      statusScope={active.toUpperCase()}
      statusDirty={dirty}
    >
      <ProductEditClient
        product={product}
        verticals={verticals}
        tags={tags}
        activeSection={SECTION[active] ?? "BASE"}
        onDirtyChange={setDirty}
      />
    </EditorShell>
  );
}
