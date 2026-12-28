"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { Building2, Check, ChevronsUpDown, LayoutGrid, Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { fmtCnpj, normalizar, type EmpresaResumo } from "@/lib/navegacao"

/** Troca de empresa mantendo a mesma tela. */
export function SeletorEmpresa({ empresas, atual }: { empresas: EmpresaResumo[]; atual: EmpresaResumo | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState("")

  const lista = useMemo(() => {
    const q = normalizar(busca.trim())
    const digitos = q.replace(/\D/g, "")
    return q
      ? empresas.filter((e) => normalizar(`${e.razao_social} ${e.cnpj}`).includes(q) || (digitos.length > 2 && e.cnpj.replace(/\D/g, "").includes(digitos)))
      : empresas
  }, [empresas, busca])

  const trocar = (id: string) => {
    setAberto(false)
    setBusca("")
    // Mantém a tela atual, menos um documento específico, que só existe na outra empresa
    const tela = pathname.match(/^\/empresa\/[^/]+(\/[^/]+)?/)?.[1] ?? ""
    router.push(`/empresa/${id}${tela}`)
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          className="flex h-10 min-w-0 max-w-[340px] items-center gap-2.5 rounded-lg px-2.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-sidebar-accent"
          title={atual?.razao_social}
          aria-label={atual ? `Empresa: ${atual.razao_social}. Trocar` : "Escolher empresa"}
        >
          <Building2 className="h-[18px] w-[18px] shrink-0 text-sidebar-primary" strokeWidth={1.75} />
          <span className="truncate text-sm font-medium text-white">{atual?.razao_social ?? "Escolher empresa"}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-sidebar-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="w-[min(380px,calc(100vw-2rem))] p-0 shadow-pop">
        {empresas.length > 6 && (
          <div className="relative border-b border-border p-2">
            <Search className="absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou CNPJ"
              aria-label="Buscar empresa"
              className="h-9 w-full rounded-md bg-muted pl-9 pr-3 text-sm outline-none"
            />
          </div>
        )}
        <ul className="max-h-72 overflow-y-auto p-1">
          {lista.map((e) => (
            <li key={e.id}>
              <button onClick={() => trocar(e.id)} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">{e.razao_social}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">{fmtCnpj(e.cnpj)}</span>
                </span>
                {atual?.id === e.id && <Check className="h-4 w-4 shrink-0 text-brand-strong" />}
              </button>
            </li>
          ))}
          {!lista.length && <li className="px-3 py-4 text-center text-sm text-muted-foreground">Nenhuma empresa encontrada</li>}
        </ul>
        <div className="border-t border-border p-1">
          <Link href="/dashboard" onClick={() => setAberto(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
            <LayoutGrid className="h-4 w-4 text-muted-foreground" /> Todas as empresas
          </Link>
          <Link href="/dashboard/companies" onClick={() => setAberto(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
            <Building2 className="h-4 w-4 text-muted-foreground" /> Cadastrar ou editar empresas
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
