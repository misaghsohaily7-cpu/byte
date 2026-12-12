/**
 * Shared HTTP security header builder used by both next.config.ts (covering
 * static assets, _next/static, _next/image, robots.txt, and sitemap.xml)
 * and src/proxy.ts (dynamic and API responses).
 */

function extraS3ConnectOrigins(): string[] {
  const origins = [
    "https://*.arvanstorage.ir",
    "https://*.arvanstorage.com",
    "https://*.r2.cloudflarestorage.com",
    "https://*.amazonaws.com",
  ];
  const rawEndpoint = process.env.S3_ENDPOINT?.trim();
  if (rawEndpoint) {
    try {
      const parsed = new URL(rawEndpoint);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        origins.push(parsed.origin);
      }
    } catch {
      // Ignore malformed optional S3 endpoint at header build time.
    }
  }
  return [...new Set(origins)];
}

export function buildContentSecurityPolicy(
  isDev = process.env.NODE_ENV === "development",
): string {
  const s3Connect = extraS3ConnectOrigins().join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${isDev ? " http:" : ""}`,
    "font-src 'self' data:",
    `connect-src 'self' ${s3Connect}${isDev ? " ws: wss:" : ""}`,
    "media-src 'self' blob: https:",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.aparat.com https://www.instagram.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function getSecurityHeaders(
  isDev = process.env.NODE_ENV === "development",
): Array<{ key: string; value: string }> {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(isDev) },
  ];
}
