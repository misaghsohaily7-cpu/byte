import type { Vertical } from "@/data/types";

/** The order BYTE uses wherever verticals are presented as a primary choice. */
export const PRIMARY_VERTICAL_ORDER = [
  "cooking",
  "coffee",
  "bakery",
  "pastry",
  "drinks",
] as const;

/** Sort the requested worlds first, then retain any additional worlds after them. */
export function orderVerticals<T extends Pick<Vertical, "id">>(verticals: readonly T[]): T[] {
  const priority = new Map<string, number>(PRIMARY_VERTICAL_ORDER.map((id, index) => [id, index]));
  return verticals
    .map((vertical, sourceIndex) => ({ vertical, sourceIndex }))
    .sort((a, b) => {
      const aPriority = priority.get(a.vertical.id) ?? Number.MAX_SAFE_INTEGER;
      const bPriority = priority.get(b.vertical.id) ?? Number.MAX_SAFE_INTEGER;
      return aPriority - bPriority || a.sourceIndex - b.sourceIndex;
    })
    .map(({ vertical }) => vertical);
}

/** Every vertical's public landing page is its stable navigation destination. */
export function verticalPageHref(id: string): string {
  return `/worlds/${encodeURIComponent(id)}`;
}
