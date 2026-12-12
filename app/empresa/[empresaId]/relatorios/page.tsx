import type React from "react"
import { FileBarChart, CheckCircle2, Clock, XCircle, FileClock, Wind, UserCheck, ListChecks } from "lucide-react"
import { gerarRelatorio, type FiltrosRelatorio } from "@/lib/server/relatorio"
import { StatusBadge } from "@/components/visual-components"
import { Button } from "@/components/ui/button"
import { AcoesRelatorio } from "./acoes"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")
const num = (n: number) => n.toLocaleString("pt-BR")

const SITUACAO: Record<string, { texto: string; tipo: "success" | "warning" | "error" | "info" | "default" }> = {
  pendente: { texto: "Não enviado", tipo: "warning" },
  rascunho: { texto: "Não enviado", tipo: "warning" },
  validado: { texto: "Não enviado", tipo: "warning" },
  enviado: { texto: "Aguardando retorno", tipo: "info" },
  processando: { texto: "Aguardando retorno", tipo: "info" },
  processado: { texto: "Aceito", tipo: "success" },
  erro: { texto: "Com erro", tipo: "error" },
  rejeitado: { texto: "Recusado", tipo: "error" },
  excluido: { texto: "Excluído", tipo: "default" },
  retificado: { texto: "Substituído", tipo: "default" },
}

export default async function RelatoriosPage({
  params,
  searchParams,
}: {
  params: Promise<{ empresaId: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const { empresaId } = await params
  const sp = await searchParams
  const filtros: FiltrosRelatorio = {
    de: sp.de || null,
    ate: sp.ate || null,
    origem: sp.origem === "todos" ? "todos" : "plataforma",
    tipo: (["S-2240", "S-2220", "S-2221", "S-2210", "S-3000"].includes(sp.tipo ?? "") ? sp.tipo : "todos") as FiltrosRelatorio["tipo"],
  }
  const r = await gerarRelatorio(empresaId, filtros)
  const periodo =
    filtros.de || filtros.ate ? `${filtros.de ? dataBR(filtros.de) : "início"} a ${filtros.ate ? dataBR(filtros.ate) : "hoje"}` : "Todo o período"

  const cards = [
    { titulo: "Total de eventos", valor: r.resumo.total, icon: FileBarChart, tom: "text-foreground bg-muted" },
    { titulo: "Aceitos pelo eSocial", valor: r.resumo.aceitos, icon: CheckCircle2, tom: "text-success bg-success/10" },
    { titulo: "Recusados / com erro", valor: r.resumo.recusados, icon: XCircle, tom: "text-destructive bg-destructive/10" },
    { titulo: "Aguardando retorno", valor: r.resumo.aguardando, icon: Clock, tom: "text-info bg-info/10" },
    { titulo: "Ainda não enviados", valor: r.resumo.naoEnviados, icon: FileClock, tom: "text-warning bg-warning/10" },
  ]

  return (
    <div className="space-y-6 relatorio">
      {/* Cabeçalho (também aparece na impressão) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Relatório de eventos de SST</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{r.empresa.razao_social}</h1>
          <p className="text-sm text-muted-foreground">
            CNPJ {r.empresa.cnpj} · {periodo} · {filtros.origem === "todos" ? "inclui histórico importado do eSocial" : "eventos gerados na plataforma"}
            {filtros.tipo !== "todos" ? ` · ${filtros.tipo}` : ""}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Emitido em {new Date(r.geradoEm).toLocaleString("pt-BR")}</p>
        </div>
        <AcoesRelatorio linhas={r.linhas} nomeArquivo={`relatorio-sst-${r.empresa.cnpj}`} />
      </div>

      {/* Filtros */}
      <form method="get" className="no-print bg-card border border-border rounded-xl shadow-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <label className="space-y-1.5 text-sm">
          <span className="text-muted-foreground">De</span>
          <input type="date" name="de" defaultValue={filtros.de ?? ""} className="w-full h-10 rounded-lg border border-input bg-card px-3 shadow-card" />
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="text-muted-foreground">Até</span>
          <input type="date" name="ate" defaultValue={filtros.ate ?? ""} className="w-full h-10 rounded-lg border border-input bg-card px-3 shadow-card" />
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="text-muted-foreground">Eventos</span>
          <select name="origem" defaultValue={filtros.origem} className="w-full h-10 rounded-lg border border-input bg-card px-3 shadow-card">
            <option value="plataforma">Gerados na plataforma</option>
            <option value="todos">Incluir histórico importado</option>
          </select>
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="text-muted-foreground">Tipo</span>
          <select name="tipo" defaultValue={filtros.tipo} className="w-full h-10 rounded-lg border border-input bg-card px-3 shadow-card">
            <option value="todos">Todos</option>
            <option value="S-2240">S-2240 · Condições ambientais</option>
            <option value="S-2220">S-2220 · ASO</option>
            <option value="S-2221">S-2221 · Toxicológico</option>
            <option value="S-2210">S-2210 · CAT</option>
            <option value="S-3000">S-3000 · Exclusões</option>
          </select>
        </label>
        <Button type="submit">Gerar relatório</Button>
      </form>

      {/* Resumo */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <div key={c.titulo} className="bg-card border border-border rounded-xl shadow-card p-4 break-inside-avoid">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm text-muted-foreground">{c.titulo}</span>
                <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 no-print", c.tom)}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{num(c.valor)}</p>
            </div>
          )
        })}
      </section>
      {(r.resumo.excluidos > 0 || r.resumo.retificados > 0 || Object.keys(r.resumo.porTipo).length > 1) && (
        <p className="text-sm text-muted-foreground">
          {Object.entries(r.resumo.porTipo)
            .map(([t, n]) => `${t}: ${num(n)}`)
            .join(" · ")}
          {r.resumo.excluidos > 0 && ` · ${num(r.resumo.excluidos)} excluído(s) no eSocial`}
          {r.resumo.retificados > 0 && ` · ${num(r.resumo.retificados)} substituído(s) por retificação`}
        </p>
      )}

      {!r.resumo.total ? (
        <section className="bg-card border border-border rounded-xl shadow-card px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">Nenhum evento neste filtro</p>
          <p className="text-sm text-muted-foreground mt-1">
            {filtros.origem === "plataforma" ? "Experimente incluir o histórico importado ou mudar o período." : "Mude o período ou o tipo de evento."}
          </p>
        </section>
      ) : (
        <>
          {/* Recusados e motivo */}
          <Secao titulo="Eventos que não deram certo" icon={XCircle} descricao="Recusados pelo eSocial ou com falha no envio, com o motivo informado no retorno.">
            {r.recusados.length ? (
              <Tabela
                cabecalho={["Trabalhador", "Evento", "Data", "Motivo"]}
                linhas={r.recusados.map((l) => [
                  <Pessoa key="p" nome={l.trabalhador} matricula={l.matricula} />,
                  l.tipo,
                  dataBR(l.data),
                  <span key="m" className="text-destructive whitespace-pre-line break-words">
                    {l.motivo ?? "Sem detalhe no retorno"}
                  </span>,
                ])}
              />
            ) : (
              <p className="text-sm text-success">Nenhum evento recusado neste filtro.</p>
            )}
          </Secao>

          {/* Agentes nocivos */}
          {r.agentes.length > 0 && (
            <Secao titulo="Agentes nocivos informados" icon={Wind} descricao="Tabela 24 do eSocial, contando os eventos S-2240 que valem (sem excluídos e substituídos).">
              <Tabela
                cabecalho={["Código", "Agente", "Eventos"]}
                linhas={r.agentes.map((a) => [<span key="c" className="font-mono">{a.codigo}</span>, a.descricao || "—", num(a.eventos)])}
                alinharUltima
              />
            </Secao>
          )}

          {/* Responsáveis */}
          {r.responsaveis.length > 0 && (
            <Secao titulo="Responsáveis técnicos" icon={UserCheck} descricao="Engenheiro ou médico do trabalho informado como responsável pelos registros ambientais.">
              <Tabela
                cabecalho={["Responsável", "CPF", "Órgão de classe", "Eventos"]}
                linhas={r.responsaveis.map((p) => [
                  p.nome,
                  <span key="c" className="tabular-nums">{p.cpf}</span>,
                  p.orgao ?? <span key="o" className="text-muted-foreground">Não informado</span>,
                  num(p.eventos),
                ])}
                alinharUltima
              />
            </Secao>
          )}

          {/* Detalhamento */}
          <Secao titulo={`Detalhamento (${num(r.linhas.length)} eventos)`} icon={ListChecks} descricao="Um evento por linha. A planilha exportada traz as mesmas colunas.">
            <Tabela
              cabecalho={["Trabalhador", "Evento", "Data", "Situação", "Agentes", "Responsável", "Recibo"]}
              linhas={r.linhas.map((l) => {
                const st = SITUACAO[l.status] ?? { texto: l.status, tipo: "default" as const }
                return [
                  <Pessoa key="p" nome={l.trabalhador} matricula={l.matricula} />,
                  <span key="e">
                    {l.tipo}
                    {l.retificacao && <span className="block text-xs text-muted-foreground">retificação</span>}
                    {l.inicioCondicao && <span className="block text-xs text-muted-foreground">desde {dataBR(l.inicioCondicao)}</span>}
                  </span>,
                  dataBR(l.data),
                  <StatusBadge key="s" status={st.texto} type={st.tipo} />,
                  l.agentes.length ? <span key="a" className="font-mono text-xs">{l.agentes.map((a) => a.codigo).join(", ")}</span> : "—",
                  l.responsaveis.length ? l.responsaveis.map((p) => (p.orgao ? `${p.nome} (${p.orgao})` : p.nome)).join("; ") : "—",
                  <span key="r" className="font-mono text-xs break-all">{l.recibo ?? "—"}</span>,
                ]
              })}
            />
          </Secao>
        </>
      )}
    </div>
  )
}

function Secao({ titulo, descricao, icon: Icon, children }: { titulo: string; descricao: string; icon: typeof FileBarChart; children: React.ReactNode }) {
  return (
    <section className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Icon className="w-4 h-4 text-brand-strong no-print" /> {titulo}
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">{descricao}</p>
      </div>
      <div className="p-0">{children}</div>
    </section>
  )
}

function Tabela({ cabecalho, linhas, alinharUltima }: { cabecalho: string[]; linhas: React.ReactNode[][]; alinharUltima?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-[0.04em] text-muted-foreground bg-muted/60">
            {cabecalho.map((c, i) => (
              <th key={c} className={cn("px-4 py-2.5 font-medium", alinharUltima && i === cabecalho.length - 1 && "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {linhas.map((l, i) => (
            <tr key={i} className="align-top break-inside-avoid">
              {l.map((c, j) => (
                <td key={j} className={cn("px-4 py-2.5 text-foreground", alinharUltima && j === l.length - 1 && "text-right tabular-nums")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Pessoa({ nome, matricula }: { nome: string | null; matricula: string | null }) {
  return (
    <span>
      <span className="font-medium">{nome ?? "—"}</span>
      {matricula && <span className="block text-xs text-muted-foreground">Matrícula {matricula}</span>}
    </span>
  )
}
