/** Resolve a DB target without allowing a local .env value to override an explicit caller target. */
export function resolveDatabaseUrl(runtimeUrl, envFileContents) {
  const explicitUrl = runtimeUrl?.trim();
  if (explicitUrl) return explicitUrl;

  const match = envFileContents.match(/^\s*DATABASE_URL\s*=\s*"?([^"\r\n]+)"?\s*$/m);
  return match?.[1]?.trim() || null;
}
