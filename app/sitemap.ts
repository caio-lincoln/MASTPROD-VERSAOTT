import type { MetadataRoute } from "next"

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://mastprod.com.br/", changeFrequency: "monthly", priority: 1 },
    { url: "https://mastprod.com.br/ver-solucao", changeFrequency: "monthly", priority: 0.6 },
  ]
}
