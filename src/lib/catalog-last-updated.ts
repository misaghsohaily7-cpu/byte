/** Return the newest valid public-content timestamp, or null for an empty catalog. */
export function latestContentUpdate(timestamps: readonly (string | null | undefined)[]): string | null {
  let newestTime = Number.NEGATIVE_INFINITY;
  let newest: string | null = null;

  for (const timestamp of timestamps) {
    if (!timestamp) continue;
    const time = Date.parse(timestamp);
    if (!Number.isFinite(time) || time <= newestTime) continue;
    newestTime = time;
    newest = new Date(time).toISOString();
  }

  return newest;
}
