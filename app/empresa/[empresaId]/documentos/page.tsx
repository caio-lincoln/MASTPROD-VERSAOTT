import Link from "next/link"
import { ArrowRight, FileText } from "lucide-react"
import { DashboardHeader } from "@/components/visual-components"
import { resumoDocumentos, type Situacao } from "@/lib/server/documentos"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const SITUACAO: Record<Situacao, { texto: string; ponto: string; cor: string }> = {
  nao_criado: { texto: "Não criado", ponto: "bg-warning", cor: "text-warning" },
  rascunho: { texto: "Rascunho", ponto: "bg-info", cor: "text-info" },
  emitido: { texto: "Emitido", ponto: "bg-success", cor: "text-success" },
  vencendo: { texto: "Vence em breve", ponto: "bg-warning", cor: "text-warning" },
  vencido: { texto: "Vencido", ponto: "bg-destructive", cor: "text-destructive" },
}

const FILTROS = [
  ["todos", "Todos"],
  ["criados", "Criados"],
  ["nao-criados", "Não criados"],
] as const

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "")
const dataHoraBR = (d: string | Date | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "")

export default async function DocumentosPage({
  params,
  searchParams,
}: {
  params: Promise<{ empresaId: string }>
  searchParams: Promise<{ filtro?: string }>
}) {
  const { empresaId } = await params
  const { filtro = "todos" } = await searchParams
  const todos = await resumoDocumentos(empresaId)
  const criaveis = todos.filter((d) => !d.tipo.link)
  const criados = criaveis.filter((d) => d.situacao !== "nao_criado").length
  const lista = todos.filter((d) =>
    filtro === "criados" ? d.situacao !== "nao_criado" && !d.tipo.link : filtro === "nao-criados" ? d.situacao === "nao_criado" && !d.tipo.link : true
  )

  return (
    <div className="space-y-6">
      <DashboardHeader title="Documentos" subtitle="Documentos de SST da empresa, com a situação e a última atualização de cada um.">
        <span className="rounded-full border border-border bg-card px-3 py-1 text-sm font-medium tabular-nums">
          {criados}/{criaveis.length} criados
        </span>
      </DashboardHeader>

      <nav className="inline-flex rounded-lg border border-border bg-card p-1" aria-label="Filtrar documentos">
        {FILTROS.map(([valor, rotulo]) => (
          <Link
            key={valor}
            href={valor === "todos" ? `/empresa/${empresaId}/documentos` : `/empresa/${empresaId}/documentos?filtro=${valor}`}
            aria-current={filtro === valor ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm transition-colors",
              filtro === valor ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {rotulo}
          </Link>
        ))}
      </nav>

      {!lista.length ? (
        <p className="text-sm text-muted-foreground">Nenhum documento neste filtro.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {lista.map(({ tipo, situacao, versao, atualizadoEm, validade, rascunhoAberto }) => {
            const s = SITUACAO[situacao]
            const href = tipo.link ? `/empresa/${empresaId}/${tipo.link.sub}` : `/empresa/${empresaId}/documentos/${tipo.chave}`
            const rodape = tipo.link
              ? tipo.link.texto
              : situacao === "nao_criado"
                ? "Clique para criar"
                : `Versão ${versao} · atualizado em ${dataHoraBR(atualizadoEm)}${rascunhoAberto && situacao !== "rascunho" ? " · rascunho aberto" : ""}`
            return (
              <Link
                key={tipo.chave}
                href={href}
                className="group flex flex-col rounded-xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold leading-snug text-foreground">{tipo.sigla}</h2>
                  {tipo.link ? (
                    <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  ) : (
                    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium shrink-0 mt-0.5", s.cor)}>
                      <span className={cn("w-2 h-2 rounded-full", s.ponto)} /> {s.texto}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground flex-1">
                  {tipo.nome}
                  {tipo.norma && <span className="text-xs"> · {tipo.norma}</span>}
                </p>
                {validade && (situacao === "emitido" || situacao === "vencendo" || situacao === "vencido") && (
                  <p className={cn("mt-2 text-xs", s.cor)}>Válido até {dataBR(validade)}</p>
                )}
                <p className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span className="truncate">{rodape}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
