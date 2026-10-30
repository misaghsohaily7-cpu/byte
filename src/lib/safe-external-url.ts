/** Accept only absolute HTTP(S) URLs suitable for use as external links. */
export function safeExternalUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname) {
      return null;
    }
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isSafeExternalUrl(value: string): boolean {
  return safeExternalUrl(value) !== null;
}
