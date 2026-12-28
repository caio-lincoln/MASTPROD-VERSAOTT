"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Menu, X } from "lucide-react"
import { WHATSAPP_URL } from "./contato"

const LINKS = [
  { href: "#servicos", label: "Serviços" },
  { href: "#como-trabalhamos", label: "Como trabalhamos" },
  { href: "#esocial", label: "eSocial" },
  { href: "#contato", label: "Contato" },
]

export function SiteHeader() {
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    if (!aberto) return
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false)
    window.addEventListener("keydown", fechar)
    return () => window.removeEventListener("keydown", fechar)
  }, [aberto])

  return (
    <header className="sticky top-0 z-50 bg-[var(--site-ink)]/95 backdrop-blur supports-[backdrop-filter]:bg-[var(--site-ink)]/85 border-b border-white/10">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 md:px-8">
        <Link href="/" className="shrink-0" aria-label="MASTPROD, página inicial">
          <Image src="/logo/LogoBrancaCurta.PNG" alt="MASTPROD" width={132} height={30} className="h-6 w-auto" priority />
        </Link>

        <nav aria-label="Seções" className="hidden md:flex items-center gap-7 text-[15px] text-[var(--site-mist)]">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="hover:text-white transition-colors">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-5">
          <Link href="/login" className="text-[15px] text-[var(--site-mist)] hover:text-white transition-colors">
            Acesso da equipe
          </Link>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-[var(--site-orange)] px-4 py-2 text-[15px] font-semibold text-[var(--site-ink)] hover:bg-[#ff7d38] transition-colors"
          >
            Falar no WhatsApp
          </a>
        </div>

        <button
          type="button"
          className="md:hidden -mr-2 p-2 text-white"
          aria-expanded={aberto}
          aria-controls="menu-site"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          onClick={() => setAberto((v) => !v)}
        >
          {aberto ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {aberto && (
        <nav id="menu-site" aria-label="Seções" className="md:hidden border-t border-white/10 px-5 pb-6 pt-2">
          <ul className="flex flex-col">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  onClick={() => setAberto(false)}
                  className="block py-3 text-lg text-white/90 border-b border-white/5"
                >
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link href="/login" className="block py-3 text-lg text-white/90">
                Acesso da equipe
              </Link>
            </li>
          </ul>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 block rounded-md bg-[var(--site-orange)] py-3 text-center font-semibold text-[var(--site-ink)]"
          >
            Falar no WhatsApp
          </a>
        </nav>
      )}
    </header>
  )
}
