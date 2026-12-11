/**
 * Accept only safe media URLs for image, avatar, and verification proof fields:
 * - Site-relative paths starting with `/` (e.g. `/uploads/...`, `/brand/...`),
 *   rejecting protocol-relative `//...`, backslash-relative `/\...`, and control chars
 * - Absolute `https://` URLs without embedded credentials
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, `http://`, etc.
 */
export function isSafeMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.startsWith("/\\");
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || !url.hostname) return false;
    if (url.username || url.password) return false;
    return true;
  } catch {
    return false;
  }
}
