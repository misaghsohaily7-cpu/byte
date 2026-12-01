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
        allow: ["/", "/partners", "/members/"],
        disallow: [
          "/api/",
          "/me$",
          "/me/",
          "/admin$",
          "/admin/",
          "/partner$",
          "/partner/",
          "/preview/",
          "/payments/",
          "/account/",
          "/auth/",
        ],
      },
    ],
    sitemap: "https://byte.food/sitemap.xml",
  };
}
