/**
 * Pure formatter for copying unchecked recipe ingredients as a clean,
 * share-ready shopping list in Persian or English.
 */

export interface ShoppingListItemInput {
  name: string;
  amount: string;
  checked: boolean;
}

export interface ShoppingListFormatInput {
  recipeTitle: string;
  variationName: string;
  items: readonly ShoppingListItemInput[];
  url?: string;
  isFa: boolean;
}

export interface ShoppingListFormatResult {
  text: string;
  remainingCount: number;
  allChecked: boolean;
}

export function formatShoppingListText(
  input: ShoppingListFormatInput,
): ShoppingListFormatResult {
  const remaining = input.items.filter((item) => !item.checked);
  if (remaining.length === 0) {
    return {
      text: "",
      remainingCount: 0,
      allChecked: input.items.length > 0,
    };
  }

  const header = input.isFa
    ? `لیست خرید — ${input.recipeTitle} (${input.variationName})`
    : `Shopping List — ${input.recipeTitle} (${input.variationName})`;

  const lines = remaining.map((item) => {
    const cleanName = item.name.trim();
    const cleanAmount = item.amount.trim();
    return cleanAmount ? `• ${cleanName}: ${cleanAmount}` : `• ${cleanName}`;
  });

  const blocks = [header, ...lines];
  if (input.url?.trim()) {
    blocks.push(
      input.isFa
        ? `از بایت: ${input.url.trim()}`
        : `From BYTE: ${input.url.trim()}`,
    );
  }

  return {
    text: blocks.join("\n"),
    remainingCount: remaining.length,
    allChecked: false,
  };
}
