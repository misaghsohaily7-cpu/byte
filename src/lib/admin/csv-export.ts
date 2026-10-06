/**
 * csv-export.ts — Rail E9 Win 2: dependency-free CSV export for the admin
 * lists. `toCsv` is PURE (a string) so the quoting/BOM contract is unit-tested
 * without a DOM; `exportToCsv` is the thin browser download wrapper and is the
 * only part that touches Blob/URL/document.
 *
 * The leading UTF-8 BOM (\uFEFF) is deliberate: Excel on Windows otherwise
 * mojibakes Persian. RFC-4180 quoting: a cell is quoted when it contains a
 * comma, quote or newline; embedded quotes double.
 */

export type CsvCell = string | number | null | undefined;

/** RFC-4180 cell: null/undefined → "", quote when comma/quote/newline. */
export function csvCell(value: CsvCell): string {
  const str = value == null ? "" : String(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/** Build the full CSV text (BOM + header row + data rows, CRLF-free \n). */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return "\uFEFF" + lines.join("\n");
}

/**
 * Download a CSV in the browser. Filename gets a `.csv` extension when absent.
 * no-op outside a DOM (SSR / tests) so importing this module is always safe.
 */
export function exportToCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const csv = toCsv(headers, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
