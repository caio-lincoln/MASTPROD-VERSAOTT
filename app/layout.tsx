import type React from "react"
import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })

const DESCRICAO =
  "Engenharia de segurança do trabalho em Aracaju (SE): PGR, PCMSO, LTCAT, laudos, perícias, treinamentos e envio dos eventos de SST ao eSocial."

// Favicon, ícone e imagem de compartilhamento ficam em app/ (favicon.ico, icon.png,
// apple-icon.png, opengraph-image.png) e o Next gera as tags sozinho.
export const metadata: Metadata = {
  metadataBase: new URL("https://mastprod.com.br"),
  title: {
    default: "MASTPROD | Produção e Segurança do Trabalho",
    template: "%s | MASTPROD",
  },
  description: DESCRICAO,
  applicationName: "MASTPROD",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "MASTPROD",
    title: "MASTPROD | Produção e Segurança do Trabalho",
    description: DESCRICAO,
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: "#1C252C",
}

import { Toaster } from "@/components/ui/sonner"

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased bg-background text-foreground`}>
        <ThemeProvider
            attribute="class"
            defaultTheme="light"
            forcedTheme="light"
            enableSystem={false}
            disableTransitionOnChange
          >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
