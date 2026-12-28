"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Building2, User } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { db } from "@/lib/data-client"
import { GRUPOS, VISAO_GERAL, fmtCnpj, hrefDe, normalizar, type EmpresaResumo } from "@/lib/navegacao"

interface Pessoa {
  id: string
  nome: string
  cpf: string
  cargo: string | null
}

const MAX_PESSOAS = 8

/** Busca rápida (Ctrl+K): telas, atalhos, empresas e funcionários da empresa em uso. */
export function BuscaRapida({
  aberta,
  onAbertaChange,
  empresa,
  empresas,
  isAdmin,
}: {
  aberta: boolean
  onAbertaChange: (v: boolean) => void
  empresa: EmpresaResumo | null
  empresas: EmpresaResumo[]
  isAdmin: boolean
}) {
  const router = useRouter()
  const [texto, setTexto] = useState("")
  const [pessoas, setPessoas] = useState<Pessoa[]>([])
  const carregadaDe = useRef<string | null>(null)
  const empresaId = empresa?.id ?? null

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        onAbertaChange(true)
      }
    }
    window.addEventListener("keydown", atalho)
    return () => window.removeEventListener("keydown", atalho)
  }, [onAbertaChange])

  // Os nomes só são carregados quando a busca é aberta, uma vez por empresa
  useEffect(() => {
    if (!aberta || !empresaId || carregadaDe.current === empresaId) return
    carregadaDe.current = empresaId
    setPessoas([])
    db.from<Pessoa[]>("funcionarios")
      .select("id, nome, cpf, cargo")
      .eq("empresa_id", empresaId)
      .order("nome")
      .then(({ data }) => {
        if (carregadaDe.current === empresaId) setPessoas(data ?? [])
      })
  }, [aberta, empresaId])

  const mudar = (v: boolean) => {
    onAbertaChange(v)
    if (!v) setTexto("")
  }
  const ir = (href: string) => {
    mudar(false)
    router.push(href)
  }

  const q = normalizar(texto.trim())
  const digitos = q.replace(/\D/g, "")
  const bate = (t: string) => q.split(/\s+/).every((p) => normalizar(t).includes(p))
  const vistos = new Set<string>()
  const telas = [{ grupo: "", itens: [VISAO_GERAL] }, ...GRUPOS.map((g) => ({ grupo: g.label, itens: [...g.itens, ...(g.atalhos?.itens ?? [])] }))]
    .flatMap((g) => g.itens.map((item) => ({ item, grupo: g.grupo, href: hrefDe(item.destino, empresaId) })))
    .filter(({ item, grupo, href }) => {
      if (!href || vistos.has(href) || (item.soAdmin && !isAdmin)) return false
      // Sem texto, mostra só as telas; os filtros e atalhos aparecem ao digitar
      if (q ? !bate(`${item.label} ${item.descricao} ${grupo}`) : item.destino.includes("?") || item.destino.includes("/", 1) && !item.destino.startsWith("/")) return false
      vistos.add(href)
      return true
    })
  const achadas = q.length >= 2 ? pessoas.filter((p) => bate(p.nome) || (digitos.length >= 3 && p.cpf.includes(digitos))).slice(0, MAX_PESSOAS) : []
  const outras = q ? empresas.filter((e) => bate(e.razao_social) || (digitos.length >= 3 && e.cnpj.replace(/\D/g, "").includes(digitos))) : []

  return (
    <Dialog open={aberta} onOpenChange={mudar}>
      <DialogContent showCloseButton={false} className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Busca rápida</DialogTitle>
        <DialogDescription className="sr-only">Digite o nome de uma tela, de um funcionário ou de uma empresa.</DialogDescription>
        <Command shouldFilter={false} className="[&_[data-slot=command-input-wrapper]]:h-14 [&_[data-slot=command-input-wrapper]]:px-4">
          <CommandInput value={texto} onValueChange={setTexto} placeholder="Buscar tela, funcionário ou empresa" className="text-base sm:text-sm" />
          <CommandList className="max-h-[min(420px,60vh)] p-1.5">
            <CommandEmpty>Nada encontrado para “{texto}”.</CommandEmpty>
            {achadas.length > 0 && (
              <CommandGroup heading="Funcionários">
                {achadas.map((p) => (
                  <CommandItem key={p.id} value={`p-${p.id}`} onSelect={() => ir(`/empresa/${empresaId}/funcionarios?busca=${encodeURIComponent(p.nome)}`)} className="px-2.5 py-2">
                    <User className="text-muted-foreground" />
                    <span className="truncate">{p.nome}</span>
                    <span className="ml-auto max-w-[45%] truncate pl-3 text-xs text-muted-foreground">{p.cargo}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {telas.length > 0 && (
              <CommandGroup heading="Telas">
                {telas.map(({ item, grupo, href }) => {
                  const Icon = item.icon
                  return (
                    <CommandItem key={href} value={`t-${href}`} onSelect={() => ir(href!)} className="px-2.5 py-2">
                      <Icon className="text-muted-foreground" />
                      <span className="truncate">{item.label}</span>
                      <span className="ml-auto shrink-0 pl-3 text-xs text-muted-foreground">{grupo}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
            {outras.length > 0 && (
              <CommandGroup heading="Empresas">
                {outras.map((e) => (
                  <CommandItem key={e.id} value={`e-${e.id}`} onSelect={() => ir(`/empresa/${e.id}`)} className="px-2.5 py-2">
                    <Building2 className="text-muted-foreground" />
                    <span className="truncate">{e.razao_social}</span>
                    <span className="ml-auto shrink-0 pl-3 text-xs tabular-nums text-muted-foreground">{fmtCnpj(e.cnpj)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
