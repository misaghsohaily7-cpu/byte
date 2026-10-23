"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createContentReader, type ContentSnapshot } from "./content-reader";
import type { Article, Product, RecipeFamily } from "./types";

export * from "./shared";
export type { ContentSnapshot } from "./content-reader";

type ContentValue = {
  content: ContentSnapshot;
  reader: ReturnType<typeof createContentReader>;
};
const ContentContext = createContext<ContentValue | null>(null);

export function ContentProvider({ content, children }: { content: ContentSnapshot; children: ReactNode }) {
  const value = useMemo(() => ({ content, reader: createContentReader(content) }), [content]);
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const value = useContext(ContentContext);
  if (!value) throw new Error("ContentProvider must wrap this content surface");
  return value.reader;
}

/** Only the selected family brings its full cooking steps into the client tree. */
export function RecipeContentProvider({ recipe, children }: { recipe: RecipeFamily; children: ReactNode }) {
  const parent = useContext(ContentContext);
  const content = useMemo(() => {
    if (!parent) throw new Error("RecipeContentProvider requires ContentProvider");
    return {
      ...parent.content,
      recipes: parent.content.recipes.map(item => item.slug === recipe.slug ? recipe : item),
    };
  }, [parent, recipe]);
  return <ContentProvider content={content}>{children}</ContentProvider>;
}

/** Only the opened article brings its full editorial body into the client tree. */
export function ArticleContentProvider({ article, children }: { article: Article; children: ReactNode }) {
  const parent = useContext(ContentContext);
  const content = useMemo(() => {
    if (!parent) throw new Error("ArticleContentProvider requires ContentProvider");
    return {
      ...parent.content,
      articles: parent.content.articles.map(item => item.slug === article.slug ? article : item),
    };
  }, [parent, article]);
  return <ContentProvider content={content}>{children}</ContentProvider>;
}

/** Only the opened product brings its full gallery and editorial detail into the client tree. */
export function ProductContentProvider({ product, children }: { product: Product; children: ReactNode }) {
  const parent = useContext(ContentContext);
  const content = useMemo(() => {
    if (!parent) throw new Error("ProductContentProvider requires ContentProvider");
    return {
      ...parent.content,
      products: parent.content.products.map(item => item.slug === product.slug ? product : item),
    };
  }, [parent, product]);
  return <ContentProvider content={content}>{children}</ContentProvider>;
}
