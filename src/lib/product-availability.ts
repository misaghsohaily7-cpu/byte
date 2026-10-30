/** Public availability without exposing the exact remaining inventory count. */
export function isProductAvailable(
  manuallyInStock: boolean,
  stockQuantity: number | null,
  reservedQuantity: number,
): boolean {
  if (!manuallyInStock) return false;
  if (stockQuantity === null) return true;
  return Number.isInteger(stockQuantity) && Number.isInteger(reservedQuantity) && stockQuantity > reservedQuantity;
}
