import Link from "next/link"
import { notFound } from "next/navigation"
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CloudDownload,
  FlaskConical,
  GraduationCap,
  HardHat,
  Layers,
  PackageMinus,
  Send,
  Stethoscope,
  type LucideIcon,
} from "lucide-react"
import { painelEmpresas } from "@/lib/server/painel"
import { alertasEmpresa, DIAS_ATENCAO, type ItemAlerta } from "@/lib/server/alertas"
import { cadastrosBase, eventosRecentes, type EventoRecente } from "@/lib/server/visao-geral"
import { resumoDocumentos } from "@/lib/server/documentos"
import { ambienteAtual } from "@/lib/esocial/events/common"
import { diasDoCertificado, montarPendencias, type CadastrosBase, type Gravidade, type Pendencia } from "@/lib/pendencias"
import { fmtCnpj, hrefDe } from "@/lib/navegacao"
import { StatusBadge } from "@/components/visual-components"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—")
const num = (n: number) => n.toLocaleString("pt-BR")
const CARTAO = "bg-card border border-border rounded-xl shadow-card"

/** Visão geral de uma empresa (o acesso já foi conferido no layout). */
export default async function EmpresaPage({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const [[e], alertas, documentos, cadastros, recentes] = await Promise.all([
    painelEmpresas([empresaId]),
    alertasEmpresa(empresaId),
    resumoDocumentos(empresaId),
    cadastrosBase(empresaId),
    eventosRecentes(empresaId),
  ])
  if (!e) notFound()
  const base = `/empresa/${empresaId}`
  const docs = documentos.filter((d) => !d.tipo.link)
  const pendencias = montarPendencias(e, alertas.itens, docs.map((d) => ({ sigla: d.tipo.sigla, situacao: d.situacao })), cadastros)
  const diasCert = diasDoCertificado(e.cert_valido_ate)
  const producao = ambienteAtual().environment === "production"

  // Sem ASO válido = vencido ou nunca registrado; "vence em breve" ainda está coberto
  const semAso = alertas.itens.filter((i) => i.categoria === "aso" && i.situacao !== "atencao").length

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground text-balance">{e.razao_social}</h1>
          <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="tabular-nums">CNPJ {fmtCnpj(e.cnpj)}</span>
            <Link href="/dashboard/settings" className="hover:underline">
              Certificado:{" "}
              <span className={cn("font-medium", diasCert === null ? "text-destructive" : diasCert <= 30 ? "text-warning" : "text-success")}>
                {diasCert === null ? (e.cert_vencido_em ? `vencido em ${fmt(e.cert_vencido_em)}` : "não cadastrado") : `válido até ${fmt(e.cert_valido_ate)}`}
              </span>
            </Link>
            <span>
              Envio: <span className={cn("font-medium", producao ? "text-destructive" : "text-info")}>{producao ? "produção (oficial)" : "produção restrita (testes)"}</span>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`${base}/funcionarios?importar=1`}>
              <CloudDownload className="w-4 h-4" /> Importar do eSocial
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`${base}/eventos?novo=S-2220`}>
              <Stethoscope className="w-4 h-4" /> Registrar ASO
            </Link>
          </Button>
          <Button asChild>
            <Link href={`${base}/eventos?novo=lote`}>
              <Layers className="w-4 h-4" /> S-2240 em lote
            </Link>
          </Button>
        </div>
      </header>

      <section aria-label="Situação da empresa" className={cn(CARTAO, "grid overflow-hidden md:grid-cols-3 md:divide-x max-md:divide-y divide-border")}>
        <Cobertura href={`${base}/eventos`} titulo="Vínculos com S-2240 gerado" textoOk={e.prontos ? `Todos gerados, ${num(e.prontos)} por enviar` : "Todos gerados"} feitos={e.vinculos - e.sem_s2240} total={e.vinculos} falta={e.sem_s2240} />
        <Cobertura href={`${base}/funcionarios`} titulo="Funcionários com ASO em dia" feitos={e.ativos - semAso} total={e.ativos} falta={semAso} />
        <Cobertura
          href={`${base}/documentos`}
          titulo="Documentos emitidos"
          feitos={docs.filter((d) => d.situacao === "emitido" || d.situacao === "vencendo").length}
          total={docs.filter((d) => d.situacao !== "nao_criado").length}
          vazio="Nenhum documento criado"
          falta={docs.filter((d) => d.situacao === "rascunho" || d.situacao === "vencido").length}
          textoFalta="em rascunho ou vencidos"
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Pendencias itens={pendencias} empresaId={empresaId} />
          <Vencimentos base={base} {...alertas} />
        </div>
        <div className="space-y-6">
          <Envios base={base} prontos={e.prontos} aguardando={e.aguardando} erros={e.com_erro} processados={e.processados} recentes={recentes} />
          <Cadastros base={base} ativos={e.ativos} c={cadastros} />
        </div>
      </div>
    </div>
  )
}

function Cobertura({ href, titulo, feitos, total, falta, textoFalta = "pendentes", textoOk = "Tudo em dia", vazio = "Nenhum funcionário ativo" }: { href: string; titulo: string; feitos: number; total: number; falta: number; textoFalta?: string; textoOk?: string; vazio?: string }) {
  const pct = total ? Math.floor((Math.max(0, feitos) / total) * 100) : 0
  return (
    <Link href={href} className="group p-5 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <p className="flex items-center justify-between text-sm font-medium text-muted-foreground">
        {titulo}
        <ChevronRight className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      </p>
      <p className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
        <span className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">{num(Math.max(0, feitos))}</span>
        <span className="text-sm text-muted-foreground">de {num(total)}</span>
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
        <div className={cn("h-full rounded-full", pct === 100 ? "bg-success" : "bg-brand")} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{!total ? vazio : falta ? `${num(falta)} ${textoFalta}` : textoOk}</p>
    </Link>
  )
}

// ---------------------------------------------------------------------------
// Pendências
// ---------------------------------------------------------------------------

const GRAVIDADE: Record<Gravidade, { icon: LucideIcon; cor: string; rotulo: string }> = {
  critica: { icon: CircleAlert, cor: "text-destructive", rotulo: "Urgente" },
  atencao: { icon: AlertTriangle, cor: "text-warning", rotulo: "Atenção" },
  rotina: { icon: Send, cor: "text-info", rotulo: "Rotina" },
}

function Pendencias({ itens, empresaId }: { itens: Pendencia[]; empresaId: string }) {
  return (
    <section className={CARTAO}>
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">O que precisa ser feito</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Do mais urgente para o menos urgente</p>
      </div>
      {!itens.length ? (
        <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-success" /> Nenhuma pendência nesta empresa.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {itens.map((p) => {
            const g = GRAVIDADE[p.gravidade]
            const Icon = g.icon
            return (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <Icon className={cn("h-[18px] w-[18px] shrink-0", g.cor)} strokeWidth={1.9} role="img" aria-label={g.rotulo} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{p.titulo}</p>
                  <p className="text-xs text-muted-foreground">{p.texto}</p>
                </div>
                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <Link href={p.destino.startsWith("#") ? p.destino : (hrefDe(p.destino, empresaId) ?? "#")}>{p.acao}</Link>
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Envios ao eSocial e cadastros
// ---------------------------------------------------------------------------

const STATUS: Record<string, { texto: string; tipo: "success" | "warning" | "error" | "info" | "default" }> = {
  pendente: { texto: "A enviar", tipo: "warning" },
  rascunho: { texto: "Rascunho", tipo: "default" },
  validado: { texto: "A enviar", tipo: "warning" },
  enviado: { texto: "Aguardando", tipo: "info" },
  processando: { texto: "Aguardando", tipo: "info" },
  processado: { texto: "Processado", tipo: "success" },
  erro: { texto: "Com erro", tipo: "error" },
  rejeitado: { texto: "Recusado", tipo: "error" },
  excluido: { texto: "Excluído", tipo: "default" },
  retificado: { texto: "Substituído", tipo: "default" },
}

function Envios({ base, prontos, aguardando, erros, processados, recentes }: { base: string; prontos: number; aguardando: number; erros: number; processados: number; recentes: EventoRecente[] }) {
  const etapas = [
    { situacao: "prontos", titulo: "A enviar", valor: prontos, cor: "text-warning" },
    { situacao: "aguardando", titulo: "Aguardando", valor: aguardando, cor: "text-info" },
    { situacao: "processados", titulo: "Processados", valor: processados, cor: "text-success" },
    { situacao: "erros", titulo: "Com erro", valor: erros, cor: "text-destructive" },
  ]
  return (
    <section className={cn(CARTAO, "overflow-hidden")}>
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">Envios ao eSocial</h2>
        <Link href={`${base}/relatorios`} className="text-xs font-medium text-brand-strong hover:underline">
          Relatório
        </Link>
      </div>
      <ul className="grid grid-cols-4 divide-x divide-border border-b border-border">
        {etapas.map((x) => (
          <li key={x.situacao}>
            <Link href={`${base}/eventos?situacao=${x.situacao}`} className="flex h-full flex-col-reverse justify-end px-1 py-3 text-center outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <span className="text-[11px] leading-4 text-muted-foreground">{x.titulo}</span>
              <span className={cn("text-xl font-semibold tabular-nums", x.valor ? x.cor : "text-muted-foreground")}>{num(x.valor)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!recentes.length ? (
        <p className="px-5 py-5 text-sm text-muted-foreground">Nenhum evento gerado na plataforma ainda.</p>
      ) : (
        <ul className="divide-y divide-border">
          {recentes.map((r) => {
            const s = STATUS[r.status] ?? { texto: r.status, tipo: "default" as const }
            return (
              <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-foreground">{r.nome ?? "Empresa"}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {r.tipo_evento}, {fmt(r.quando)}
                  </p>
                </div>
                <StatusBadge status={s.texto} type={s.tipo} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Cadastros({ base, ativos, c }: { base: string; ativos: number; c: CadastrosBase }) {
  const linhas: [string, string, number][] = [
    ["funcionarios", "Funcionários ativos", ativos],
    ["ambientes", "Ambientes de trabalho", c.ambientes],
    ["ambientes", "Responsáveis técnicos", c.responsaveis],
    ["ghe", "GHE", c.ghes],
    ["riscos", "Riscos no inventário", c.riscos],
    ["saude", "Médicos", c.medicos],
    ["treinamentos", "Treinamentos", c.treinamentos],
    ["epis", "EPIs", c.epis],
  ]
  return (
    <section className={cn(CARTAO, "overflow-hidden")}>
      <h2 className="border-b border-border px-5 py-4 text-base font-semibold text-foreground">Cadastros</h2>
      <ul className="py-1.5">
        {linhas.map(([sub, rotulo, valor]) => (
          <li key={rotulo}>
            <Link href={`${base}/${sub}`} className="flex items-center justify-between px-5 py-2 text-sm outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <span className="text-foreground">{rotulo}</span>
              {valor ? <span className="font-medium tabular-nums text-foreground">{num(valor)}</span> : <span className="text-xs text-brand-strong">Cadastrar</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Vencimentos
// ---------------------------------------------------------------------------

const CATEGORIAS: { id: ItemAlerta["categoria"]; titulo: string; icon: LucideIcon; sub: string }[] = [
  { id: "aso", titulo: "ASO (NR-7)", icon: Stethoscope, sub: "eventos" },
  { id: "toxicologico", titulo: "Exame toxicológico", icon: FlaskConical, sub: "eventos" },
  { id: "treinamento", titulo: "Treinamentos", icon: GraduationCap, sub: "treinamentos" },
  { id: "epi_ca", titulo: "CA de EPI", icon: HardHat, sub: "epis" },
  { id: "epi_estoque", titulo: "Estoque de EPI", icon: PackageMinus, sub: "epis" },
]

const POR_CATEGORIA = 5
// Datas puras (AAAA-MM-DD): formata sem passar por Date, que deslocaria um dia no fuso do Brasil
const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")

const ROTULO: Record<ItemAlerta["situacao"], { texto: (i: ItemAlerta) => string; classe: string }> = {
  vencido: { texto: (i) => `Venceu em ${dataBR(i.vence_em)}`, classe: "bg-destructive/10 text-destructive" },
  atencao: { texto: (i) => (i.vence_em ? `Vence em ${dataBR(i.vence_em)}` : "Repor"), classe: "bg-warning/10 text-warning" },
  sem_registro: { texto: () => "Sem registro", classe: "bg-muted text-muted-foreground" },
}

function Vencimentos({ base, itens, vencidos, atencao, semRegistro }: { base: string } & Awaited<ReturnType<typeof alertasEmpresa>>) {
  const grupos = CATEGORIAS.map((c) => ({ ...c, itens: itens.filter((i) => i.categoria === c.id) })).filter((g) => g.itens.length)
  return (
    <section id="vencimentos" className="scroll-mt-6 bg-card border border-border rounded-xl shadow-card">
      <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-muted-foreground" /> Vencimentos
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Exames, treinamentos e EPIs, até {DIAS_ATENCAO} dias à frente
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          {vencidos > 0 && <span className={cn("rounded-full px-2.5 py-1", ROTULO.vencido.classe)}>{num(vencidos)} {vencidos === 1 ? "vencido" : "vencidos"}</span>}
          {atencao > 0 && <span className={cn("rounded-full px-2.5 py-1", ROTULO.atencao.classe)}>{num(atencao)} a vencer ou repor</span>}
          {semRegistro > 0 && <span className={cn("rounded-full px-2.5 py-1", ROTULO.sem_registro.classe)}>{num(semRegistro)} sem ASO</span>}
        </div>
      </div>
      {grupos.length === 0 ? (
        <p className="px-6 py-5 text-sm text-muted-foreground flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-success" /> Nada vencido nem vencendo nos próximos {DIAS_ATENCAO} dias.
        </p>
      ) : (
        <div className="p-3 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
          {grupos.map((g) => {
            const Icon = g.icon
            const resto = g.itens.length - POR_CATEGORIA
            return (
              <div key={g.id} className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground flex items-center gap-2">
                    <Icon className="w-4 h-4 text-muted-foreground" /> {g.titulo}
                  </p>
                  <span className="text-xs text-muted-foreground">{num(g.itens.length)}</span>
                </div>
                <ul className="mt-2 divide-y divide-border">
                  {g.itens.slice(0, POR_CATEGORIA).map((i, idx) => {
                    const r = ROTULO[i.situacao]
                    return (
                      <li key={idx} className="py-1.5 flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block text-sm text-foreground truncate">{i.titulo}</span>
                          <span className="block text-xs text-muted-foreground truncate">{i.detalhe}</span>
                        </span>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", r.classe)}>{r.texto(i)}</span>
                      </li>
                    )
                  })}
                </ul>
                <Link href={`${base}/${g.sub}`} className="mt-1 inline-block text-xs font-medium text-brand-strong hover:underline">
                  {resto > 0 ? `Ver mais ${num(resto)}` : "Abrir"}
                </Link>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
