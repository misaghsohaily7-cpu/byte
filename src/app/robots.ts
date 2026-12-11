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
        allow: ["/", "/partners", "/members/", "/creators/"],
        disallow: [
          "/api/",
          "/me$",
          "/me/",
          "/admin$",
          "/admin/",
          "/partner$",
          "/partner/",
          "/creator$",
          "/creator/",
          "/editor$",
          "/editor/",
          "/preview/",
          "/payments/",
          "/account/",
          "/auth/",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify-email",
          "/cart",
          "/search",
        ],
      },
    ],
    sitemap: "https://byte.food/sitemap.xml",
  };
}
