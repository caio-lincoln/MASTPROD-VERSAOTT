"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { Contador } from "./menu-central"
import { GRUPOS, VISAO_GERAL, hrefDe, localizar, telasDoGrupo, type Contadores, type EmpresaResumo, type ItemNav } from "@/lib/navegacao"
import { cn } from "@/lib/utils"

/** Menu em telas pequenas: as mesmas áreas do menu central, todas abertas numa gaveta. */
export function MenuCelular({
  aberto,
  onAbertoChange,
  empresa,
  contadores,
  isAdmin,
}: {
  aberto: boolean
  onAbertoChange: (v: boolean) => void
  empresa: EmpresaResumo | null
  contadores: Contadores | null
  isAdmin: boolean
}) {
  const pathname = usePathname()
  const { item: atual } = localizar(pathname)
  useEffect(() => onAbertoChange(false), [pathname, onAbertoChange])

  const linha = (i: ItemNav) => {
    const href = hrefDe(i.destino, empresa?.id ?? null)
    if (!href) return null
    const Icon = i.icon
    return (
      <li key={i.destino}>
        <Link
          href={href}
          onClick={() => onAbertoChange(false)}
          aria-current={i === atual ? "page" : undefined}
          className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm", i === atual ? "bg-accent font-medium text-foreground" : "text-foreground hover:bg-accent")}
        >
          <Icon className={cn("h-[18px] w-[18px] shrink-0", i === atual ? "text-brand-strong" : "text-muted-foreground")} strokeWidth={1.75} />
          <span className="flex-1">{i.label}</span>
          <Contador item={i} contadores={contadores} />
        </Link>
      </li>
    )
  }

  return (
    <DialogPrimitive.Root open={aberto} onOpenChange={onAbertoChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0f1317]/50 lg:hidden" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-[min(320px,88vw)] flex-col bg-card shadow-pop outline-none motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-left lg:hidden"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border pl-6 pr-3">
            <DialogPrimitive.Title className="text-sm font-semibold">Menu</DialogPrimitive.Title>
            <DialogPrimitive.Close aria-label="Fechar menu" className="rounded-md p-2 text-muted-foreground hover:bg-accent">
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          <nav aria-label="Menu principal" className="flex-1 space-y-5 overflow-y-auto p-3 pb-8">
            {empresa ? <ul>{linha(VISAO_GERAL)}</ul> : <p className="px-3 pt-2 text-sm text-muted-foreground">Escolha uma empresa no topo da tela para ver as telas dela.</p>}
            {GRUPOS.filter((g) => empresa || g.escopo === "geral").map((g) => (
              <div key={g.id}>
                <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{g.label}</p>
                <ul>{telasDoGrupo(g, isAdmin).map(linha)}</ul>
              </div>
            ))}
          </nav>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
