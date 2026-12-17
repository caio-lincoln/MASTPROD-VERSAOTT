import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MASTPROD | Produção e Segurança do Trabalho",
    short_name: "MASTPROD",
    description: "Engenharia de segurança do trabalho e gestão de SST no eSocial.",
    start_url: "/login",
    display: "standalone",
    background_color: "#1C252C",
    theme_color: "#1C252C",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
