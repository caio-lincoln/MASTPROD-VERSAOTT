import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/empresa", "/api", "/login"] },
    sitemap: "https://mastprod.com.br/sitemap.xml",
  }
}
