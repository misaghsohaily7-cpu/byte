"use client";

/**
 * U — article UNIFIED editor. ONE URL (/admin/articles/{slug}/edit), ONE
 * tab system (?tab=base|content|seo), ONE shell header (breadcrumb, title,
 * PUBLISH, save-status).
 *
 * The existing ArticleEditClient mounts ONCE with `activeSection`; the
 * island keeps its own save button/API, autosave-less payload flow and
 * unsaved edits survive tab switches (single instance → no state reset).
 * The old B2 full editor's LINKS tab is superseded by the content hub.
 */

import { useState } from "react";
import { EditorShell, useEditorTab } from "@/components/admin/editor-shell";
import { ArticleEditClient } from "./edit-client";

type ArticleData = React.ComponentProps<typeof ArticleEditClient>["article"];
type AuthorOption = React.ComponentProps<typeof ArticleEditClient>["authors"][number];
type VerticalOption = React.ComponentProps<typeof ArticleEditClient>["verticals"][number];
type TagOption = React.ComponentProps<typeof ArticleEditClient>["tags"][number];
type RecipeOption = NonNullable<React.ComponentProps<typeof ArticleEditClient>["recipes"]>[number];
type ArticleOption = NonNullable<React.ComponentProps<typeof ArticleEditClient>["articles"]>[number];
type ProductOption = NonNullable<React.ComponentProps<typeof ArticleEditClient>["products"]>[number];

const TABS = [
  { key: "base", label: "BASE", descFa: "عنوان، نگارنده و ستون موضوعی", descEn: "Title, author & vertical" },
  { key: "content", label: "CONTENT", descFa: "متن اصلی و نکته‌های کلیدی", descEn: "Body text & key takeaways" },
  { key: "seo", label: "SEO", descFa: "عنوان و توضیح متا", descEn: "Meta title & description" },
] as const;

const TAB_KEYS: string[] = TABS.map((t) => t.key);

/* ?tab= → the island's activeSection */
const SECTION: Record<string, "BASE" | "CONTENT" | "SEO"> = {
  base: "BASE",
  content: "CONTENT",
  seo: "SEO",
};

export function ArticleEditShell({
  article,
  authors,
  verticals,
  tags,
  recipes = [],
  articles = [],
  products = [],
}: {
  article: ArticleData;
  authors: AuthorOption[];
  verticals: VerticalOption[];
  tags: TagOption[];
  recipes?: RecipeOption[];
  articles?: ArticleOption[];
  products?: ProductOption[];
}) {
  const { active, setTab } = useEditorTab(TAB_KEYS, "base");
  const [dirty, setDirty] = useState(false);

  return (
    <EditorShell
      type="ARTICLE"
      slug={article.slug}
      titleFa={article.titleFa}
      tabs={TABS.map((t) => ({ ...t }))}
      activeTab={active}
      onTabChange={setTab}
      publish={{
        published: article.published,
        statusFa: article.statusFa,
        statusEn: article.statusEn,
      }}
      publishApi={`/api/admin/articles/${article.id}/publish`}
      entityId={article.id}
      statusScope={active.toUpperCase()}
      statusDirty={dirty}
    >
      <ArticleEditClient
        article={article}
        authors={authors}
        verticals={verticals}
        tags={tags}
        recipes={recipes}
        articles={articles}
        products={products}
        activeSection={SECTION[active] ?? "BASE"}
        onDirtyChange={setDirty}
      />
    </EditorShell>
  );
}
