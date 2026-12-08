"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createContentReader, type ContentSnapshot } from "./content-reader";
import type { Article, Ingredient, Product, RecipeFamily } from "./types";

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

function upsertByKey<T>(items: T[], next: T, keyOf: (item: T) => string): T[] {
  const target = keyOf(next);
  let replaced = false;
  const mapped = items.map((item) => {
    if (keyOf(item) !== target) return item;
    replaced = true;
    return next;
  });
  return replaced ? mapped : [...mapped, next];
}

function mergeIngredients(existing: Ingredient[], incoming?: Ingredient[]): Ingredient[] {
  if (!incoming?.length) return existing;
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const merged = existing.map((item) => incomingById.get(item.id) ?? item);
  const existingIds = new Set(existing.map((item) => item.id));
  for (const item of incoming) {
    if (!existingIds.has(item.id)) merged.push(item);
  }
  return merged;
}

/** Only the selected family brings its full cooking steps and ingredient facts into the client tree. */
export function RecipeContentProvider({
  recipe,
  ingredients,
  children,
}: {
  recipe: RecipeFamily;
  ingredients?: Ingredient[];
  children: ReactNode;
}) {
  const parent = useContext(ContentContext);
  const content = useMemo(() => {
    if (!parent) throw new Error("RecipeContentProvider requires ContentProvider");
    return {
      ...parent.content,
      recipes: upsertByKey(parent.content.recipes, recipe, (item) => item.slug),
      ingredients: mergeIngredients(parent.content.ingredients, ingredients),
    };
  }, [parent, recipe, ingredients]);
  return <ContentProvider content={content}>{children}</ContentProvider>;
}

/** Only the opened article brings its full editorial body into the client tree. */
export function ArticleContentProvider({ article, children }: { article: Article; children: ReactNode }) {
  const parent = useContext(ContentContext);
  const content = useMemo(() => {
    if (!parent) throw new Error("ArticleContentProvider requires ContentProvider");
    return {
      ...parent.content,
      articles: upsertByKey(parent.content.articles, article, (item) => item.slug),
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
      products: upsertByKey(parent.content.products, product, (item) => item.slug),
    };
  }, [parent, product]);
  return <ContentProvider content={content}>{children}</ContentProvider>;
}
