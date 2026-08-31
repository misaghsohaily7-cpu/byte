import type { MetadataRoute } from "next";

/**
 * /robots.txt (R2 rule 4). Everything public is crawlable; the API,
 * the account area and future admin surfaces are not.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/me", "/admin"],
      },
    ],
    sitemap: "https://byte.food/sitemap.xml",
  };
}
