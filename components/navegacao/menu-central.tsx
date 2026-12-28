"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import * as Nav from "@radix-ui/react-navigation-menu"
import { ChevronDown } from "lucide-react"
import { GRUPOS, VISAO_GERAL, hrefDe, localizar, telasDoGrupo, type Contadores, type EmpresaResumo, type GrupoNav, type ItemNav } from "@/lib/navegacao"
import { cn } from "@/lib/utils"

export function Contador({ item, contadores }: { item: ItemNav; contadores: Contadores | null }) {
  const valor = item.contador && contadores ? contadores[item.contador.campo] : 0
  if (!item.contador || !valor) return null
  const { tom, texto } = item.contador
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 tabular-nums",
        tom === "erro" && "bg-destructive/10 text-destructive",
        tom === "atencao" && "bg-warning/10 text-warning",
        tom === "neutro" && "bg-muted text-muted-foreground"
      )}
    >
      {texto(valor)}
    </span>
  )
}

function ItemPainel({ item, empresaId, contadores, ativo, compacto }: { item: ItemNav; empresaId: string | null; contadores: Contadores | null; ativo?: boolean; compacto?: boolean }) {
  const Icon = item.icon
  const href = hrefDe(item.destino, empresaId)
  if (!href) return null
  return (
    <li>
      <Nav.Link asChild active={ativo}>
        <Link
          href={href}
          className={cn(
            "group/item flex items-start gap-3 rounded-lg outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
            compacto ? "px-2.5 py-2" : "p-3",
            ativo && "bg-accent"
          )}
        >
          <Icon
            className={cn("mt-px h-[18px] w-[18px] shrink-0 transition-colors group-hover/item:text-brand-strong", ativo ? "text-brand-strong" : "text-muted-foreground")}
            strokeWidth={1.75}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium leading-5 text-foreground">{item.label}</span>
              <Contador item={item} contadores={contadores} />
            </span>
            <span className="block text-xs leading-[1.45] text-muted-foreground">{item.descricao}</span>
          </span>
        </Link>
      </Nav.Link>
    </li>
  )
}

function Painel({ grupo, empresa, contadores, isAdmin, telaAtual }: { grupo: GrupoNav; empresa: EmpresaResumo | null; contadores: Contadores | null; isAdmin: boolean; telaAtual: ItemNav | null }) {
  if (grupo.escopo === "empresa" && !empresa) {
    return (
      <div className="w-[380px] p-6">
        <p className="text-sm font-medium text-foreground">Escolha uma empresa primeiro</p>
        <p className="mt-1 text-sm text-muted-foreground">Estas telas mostram os dados de uma empresa por vez.</p>
        <Nav.Link asChild>
          <Link href="/dashboard" className="mt-3 inline-block text-sm font-medium text-brand-strong hover:underline">
            Ver todas as empresas
          </Link>
        </Nav.Link>
      </div>
    )
  }
  const empresaId = empresa?.id ?? null
  const itens = grupo.itens.filter((i) => isAdmin || !i.soAdmin)
  return (
    <div className="flex">
      <ul className={cn("grid content-start gap-1 p-3", itens.length > 3 ? "w-[580px] grid-cols-2" : "w-[360px] grid-cols-1")}>
        {itens.map((i) => (
          <ItemPainel key={i.destino} item={i} empresaId={empresaId} contadores={contadores} ativo={i === telaAtual} />
        ))}
      </ul>
      {grupo.atalhos && (
        <div className="w-[290px] border-l border-border bg-background/70 p-3">
          <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted-foreground">{grupo.atalhos.titulo}</p>
          <ul>
            {grupo.atalhos.itens.map((i) => (
              <ItemPainel key={i.destino} item={i} empresaId={empresaId} contadores={contadores} compacto />
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

const GATILHO =
  "group/gatilho relative flex h-12 items-center gap-1.5 whitespace-nowrap px-3.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:px-5"
const marca = (ativo: boolean) =>
  cn(
    "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-brand after:transition-transform after:duration-200 xl:after:inset-x-4",
    ativo ? "font-semibold text-foreground after:scale-x-100" : "font-medium text-muted-foreground after:scale-x-0 hover:text-foreground data-[state=open]:text-foreground"
  )

/** Menu central: cada área abre um painel ao passar o mouse, ao clicar ou pelo teclado. */
export function MenuCentral({ empresa, contadores, isAdmin }: { empresa: EmpresaResumo | null; contadores: Contadores | null; isAdmin: boolean }) {
  const pathname = usePathname()
  const { grupo: grupoAtual, item: telaAtual } = localizar(pathname)
  const [aberto, setAberto] = useState("")

  useEffect(() => setAberto(""), [pathname])

  // O painel já abriu ao passar o mouse: o clique que vem em seguida não deve fechá-lo
  const manterAberto = (e: React.MouseEvent<HTMLButtonElement>) => {
    if ((e.nativeEvent as PointerEvent).pointerType === "mouse" && e.currentTarget.dataset.state === "open") e.preventDefault()
  }

  return (
    <Nav.Root value={aberto} onValueChange={setAberto} delayDuration={80} aria-label="Menu principal" className="relative hidden justify-center lg:flex">
      <Nav.List className="flex items-center">
        <Nav.Item value="visao-geral">
          <Nav.Link asChild active={telaAtual === VISAO_GERAL}>
            <Link href={hrefDe("", empresa?.id ?? null) ?? "/dashboard"} className={cn(GATILHO, marca(telaAtual === VISAO_GERAL))}>
              {VISAO_GERAL.label}
            </Link>
          </Nav.Link>
        </Nav.Item>
        {GRUPOS.map((g) => (
          <Nav.Item key={g.id} value={g.id}>
            <Nav.Trigger onClick={manterAberto} className={cn(GATILHO, marca(grupoAtual === g))}>
              {g.label}
              {g.id === "esocial" && !!contadores?.com_erro && <span className="h-1.5 w-1.5 rounded-full bg-destructive" role="img" aria-label="Há eventos com erro" />}
              <ChevronDown className="h-3.5 w-3.5 opacity-60 transition-transform duration-200 group-data-[state=open]/gatilho:rotate-180" aria-hidden />
            </Nav.Trigger>
            <Nav.Content className="absolute left-0 top-0 motion-safe:data-[motion^=from-]:animate-in motion-safe:data-[motion^=to-]:animate-out motion-safe:data-[motion^=from-]:fade-in motion-safe:data-[motion^=to-]:fade-out motion-safe:data-[motion=from-end]:slide-in-from-right-16 motion-safe:data-[motion=from-start]:slide-in-from-left-16 motion-safe:data-[motion=to-end]:slide-out-to-right-16 motion-safe:data-[motion=to-start]:slide-out-to-left-16">
              <Painel grupo={g} empresa={empresa} contadores={contadores} isAdmin={isAdmin} telaAtual={telaAtual} />
            </Nav.Content>
          </Nav.Item>
        ))}
      </Nav.List>
      {/* Sem animação de entrada aqui: o Chrome deixava o painel em branco ao animar enquanto o tamanho era medido */}
      <div className="absolute inset-x-0 top-full flex justify-center">
        <Nav.Viewport className="relative h-[var(--radix-navigation-menu-viewport-height)] w-[var(--radix-navigation-menu-viewport-width)] origin-top overflow-hidden rounded-b-xl border border-t-0 border-border bg-popover shadow-pop motion-safe:transition-[width,height] motion-safe:duration-200" />
      </div>
    </Nav.Root>
  )
}

/** Abas com as telas da área aberta, no topo do conteúdo. */
export function AbasDaArea({ empresaId, isAdmin }: { empresaId: string | null; isAdmin: boolean }) {
  const { grupo, item } = localizar(usePathname())
  if (!grupo) return null
  const telas = telasDoGrupo(grupo, isAdmin)
  if (telas.length < 2) return null
  return (
    <nav aria-label={`Telas de ${grupo.label}`} className="no-print -mx-4 mb-6 overflow-x-auto [scrollbar-width:none] px-4 sm:mx-0 sm:px-0">
      <ul className="inline-flex gap-1">
        {telas.map((t) => {
          const href = hrefDe(t.destino, empresaId)
          if (!href) return null
          const ativo = t === item
          return (
            <li key={t.destino}>
              <Link
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "block whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  ativo ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
