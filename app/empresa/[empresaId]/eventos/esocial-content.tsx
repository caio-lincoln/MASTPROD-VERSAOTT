"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Plus,
  Layers,
  Send,
  RefreshCw,
  FileText,
  Download,
  MoreHorizontal,
  Trash2,
  Eye,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileClock,
  KeyRound,
  Building2,
  Users,
  ChevronDown,
  History,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Pagination } from "@/components/pagination"
import { Modal, DetailGrid, DetailItem, DetailSection, ModalNotice, ConfirmModal } from "@/components/ui/modal"
import { DashboardHeader, StatusBadge } from "@/components/visual-components"
import EventS2240Modal from "@/components/event-s2240-modal"
import S2240BatchModal from "@/components/s2240-batch-modal"
import EventS2220Modal from "@/components/event-s2220-modal"
import EventS2221Modal from "@/components/event-s2221-modal"
import EventS2210Modal from "@/components/event-s2210-modal"
import { db } from "@/lib/data-client"
import { transmitEvent, consultEvent, regenerateEventXml } from "@/lib/esocial/transmission/gateway"
import { cn } from "@/lib/utils"
import { ConteudoEvento, resumoS2240 } from "@/components/esocial-conteudo-evento"

// ---------------------------------------------------------------------------
// Tipos e regras de apresentação
// ---------------------------------------------------------------------------

interface EventoRow {
  id: string
  tipo_evento: string
  status: string
  origem: string | null
  created_at: string
  updated_at: string | null
  protocolo: string | null
  recibo: string | null
  mensagem_erro: string | null
  empresa_id: string
  funcionario_id: string | null
  xml_envio: string | null
  funcionario: { nome: string; cpf: string } | null
}

interface Empresa {
  id: string
  razao_social: string
  cnpj: string
}

type Grupo = "prontos" | "aguardando" | "processados" | "erros" | "historico"

const GRUPOS: { id: Grupo; titulo: string; descricao: string; icon: typeof Send; tom: string }[] = [
  { id: "prontos", titulo: "Prontos para enviar", descricao: "Gerados e validados", icon: FileClock, tom: "text-warning bg-warning/10" },
  { id: "aguardando", titulo: "Aguardando retorno", descricao: "Enviados, em processamento", icon: Clock, tom: "text-info bg-info/10" },
  { id: "processados", titulo: "Processados", descricao: "Aceitos pelo eSocial", icon: CheckCircle2, tom: "text-success bg-success/10" },
  { id: "erros", titulo: "Com erro", descricao: "Recusados ou com falha", icon: AlertCircle, tom: "text-destructive bg-destructive/10" },
]

function grupoDe(e: EventoRow): Grupo {
  if (e.origem === "esocial") return "historico"
  if (["pendente", "rascunho", "validado"].includes(e.status)) return "prontos"
  if (["enviado", "processando"].includes(e.status)) return "aguardando"
  if (["erro", "rejeitado"].includes(e.status)) return "erros"
  return "processados"
}

const ROTULO_STATUS: Record<string, { texto: string; tipo: "success" | "warning" | "error" | "info" | "default" }> = {
  pendente: { texto: "Pronto para enviar", tipo: "warning" },
  rascunho: { texto: "Rascunho", tipo: "default" },
  validado: { texto: "Pronto para enviar", tipo: "warning" },
  processando: { texto: "Aguardando retorno", tipo: "info" },
  enviado: { texto: "Aguardando retorno", tipo: "info" },
  processado: { texto: "Processado", tipo: "success" },
  erro: { texto: "Com erro", tipo: "error" },
  rejeitado: { texto: "Recusado", tipo: "error" },
  excluido: { texto: "Excluído no eSocial", tipo: "default" },
  retificado: { texto: "Substituído (retificado)", tipo: "default" },
}

const statusDe = (e: EventoRow) =>
  e.origem === "esocial" && e.status === "processado" ? { texto: "Histórico", tipo: "default" as const } : ROTULO_STATUS[e.status] ?? { texto: e.status, tipo: "default" as const }

const tag = (xml: string | null, nome: string) => (xml ? xml.match(new RegExp(`<${nome}>([^<]+)</${nome}>`))?.[1] ?? null : null)
const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : null)

/** Resumo legível de cada evento a partir do XML. */
function resumo(e: EventoRow): string {
  const x = e.xml_envio
  if (e.tipo_evento === "S-2240") {
    const ini = dataBR(tag(x, "dtIniCondicao"))
    const agentes = [...(x ?? "").matchAll(/<codAgNoc>([^<]+)</g)].map((m) => m[1])
    const semAgente = agentes.length === 1 && agentes[0] === "09.01.001"
    return `Condição desde ${ini ?? "—"} · ${semAgente ? "sem agente nocivo" : `${agentes.length} agente(s)`}`
  }
  if (e.tipo_evento === "S-2220") return `ASO de ${dataBR(tag(x, "dtAso")) ?? "—"}`
  if (e.tipo_evento === "S-2221") return `Toxicológico de ${dataBR(tag(x, "dtExame")) ?? "—"}`
  if (e.tipo_evento === "S-2210") return `Acidente em ${dataBR(tag(x, "dtAcid")) ?? "—"}`
  if (e.tipo_evento === "S-3000") return `Exclui o ${tag(x, "tpEvento") ?? "evento"} de recibo ${tag(x, "nrRecEvt") ?? "—"}`
  return e.tipo_evento
}

const NOMES_EVENTO: Record<string, string> = {
  "S-3000": "Exclusão de evento",
  "S-2240": "Condições ambientais",
  "S-2220": "Saúde do trabalhador (ASO)",
  "S-2221": "Exame toxicológico (motorista)",
  "S-2210": "Acidente de trabalho (CAT)",
}

const POR_PAGINA = 25

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export default function ESocialContent({ environment }: { environment: "production" | "homologation" }) {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [empresaId, setEmpresaId] = useState<string>("")
  const [eventos, setEventos] = useState<EventoRow[]>([])
  const [ativos, setAtivos] = useState<Record<string, number>>({})
  const [certValidade, setCertValidade] = useState<Record<string, string | null>>({})
  const [carregando, setCarregando] = useState(true)

  const [grupo, setGrupo] = useState<Grupo>("prontos")
  const [tipo, setTipo] = useState<string>("todos")
  const [busca, setBusca] = useState("")
  const [pagina, setPagina] = useState(1)
  const [selecionados, setSelecionados] = useState<string[]>([])

  const [novo, setNovo] = useState<"S-2240" | "S-2220" | "S-2221" | "S-2210" | "lote" | null>(null)
  const [detalhe, setDetalhe] = useState<EventoRow | null>(null)
  const [excluir, setExcluir] = useState<EventoRow | null>(null)
  const [excluirEsocial, setExcluirEsocial] = useState<EventoRow | null>(null)
  const [retificar, setRetificar] = useState<EventoRow | null>(null)
  const [envio, setEnvio] = useState<EventoRow[] | null>(null)
  const [progresso, setProgresso] = useState<{ feitos: number; total: number; ok: number; falhas: number } | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const [{ data: emps }, { data: evs }, { data: funcs }, { data: certs }] = await Promise.all([
      db.from("empresas").select("id, razao_social, cnpj").order("razao_social"),
      db
        .from("esocial_eventos")
        .select(
          "id, tipo_evento, status, origem, created_at, updated_at, protocolo, recibo, mensagem_erro, empresa_id, funcionario_id, xml_envio, funcionario:funcionarios(nome, cpf)"
        )
        .order("created_at", { ascending: false }),
      db.from("funcionarios").select("empresa_id, status").eq("status", "ativo"),
      db.from("company_certificates").select("company_id, certificate:certificates(valid_to)"),
    ])
    const lista = (emps || []) as Empresa[]
    setEmpresas(lista)
    setEmpresaId((atual) => atual || lista[0]?.id || "")
    setEventos((evs || []) as EventoRow[])
    const cont: Record<string, number> = {}
    for (const f of (funcs || []) as { empresa_id: string }[]) cont[f.empresa_id] = (cont[f.empresa_id] ?? 0) + 1
    setAtivos(cont)
    // Validade mais longa entre os certificados vigentes de cada empresa
    const val: Record<string, string | null> = {}
    for (const c of (certs || []) as { company_id: string; certificate: { valid_to: string | null } | null }[]) {
      const v = c.certificate?.valid_to ?? null
      if (v && new Date(v).getTime() > Date.now() && (!val[c.company_id] || v > (val[c.company_id] as string))) val[c.company_id] = v
    }
    setCertValidade(val)
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const empresa = empresas.find((e) => e.id === empresaId) ?? null
  const daEmpresa = useMemo(() => eventos.filter((e) => !empresaId || e.empresa_id === empresaId), [eventos, empresaId])

  const contagem = useMemo(() => {
    const c: Record<Grupo, number> = { prontos: 0, aguardando: 0, processados: 0, erros: 0, historico: 0 }
    for (const e of daEmpresa) c[grupoDe(e)]++
    return c
  }, [daEmpresa])

  const tiposExistentes = useMemo(() => [...new Set(daEmpresa.map((e) => e.tipo_evento))].sort(), [daEmpresa])

  const filtrados = useMemo(() => {
    const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    const q = norm(busca.trim())
    return daEmpresa.filter((e) => {
      if (grupoDe(e) !== grupo) return false
      if (tipo !== "todos" && e.tipo_evento !== tipo) return false
      if (!q) return true
      return norm(`${e.funcionario?.nome ?? ""} ${e.funcionario?.cpf ?? ""} ${tag(e.xml_envio, "matricula") ?? ""} ${e.recibo ?? ""}`).includes(q)
    })
  }, [daEmpresa, grupo, tipo, busca])

  useEffect(() => {
    setPagina(1)
    setSelecionados([])
  }, [grupo, tipo, busca, empresaId])

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const visiveis = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)
  const podeSelecionar = grupo === "prontos" || grupo === "erros"
  const todosMarcados = visiveis.length > 0 && visiveis.every((e) => selecionados.includes(e.id))

  // -------------------------------------------------------------------------
  // Ações
  // -------------------------------------------------------------------------

  const baixarXml = async (e: EventoRow, tipoXml: "envio" | "retorno") => {
    let conteudo = e.xml_envio
    if (tipoXml === "retorno") {
      const { data } = await db.from("esocial_eventos").select("xml_retorno").eq("id", e.id).single()
      conteudo = (data as { xml_retorno: string | null } | null)?.xml_retorno ?? null
    }
    if (!conteudo) {
      toast.error("XML não disponível para este evento.")
      return
    }
    const url = URL.createObjectURL(new Blob([conteudo], { type: "application/xml" }))
    const a = document.createElement("a")
    a.href = url
    const nome = (e.funcionario?.nome ?? "evento").replace(/\s+/g, "-").toLowerCase()
    a.download = `${e.tipo_evento}-${nome}-${tipoXml}.xml`
    a.click()
    URL.revokeObjectURL(url)
  }

  const consultar = async (e: EventoRow, silencioso = false) => {
    setOcupado(e.id)
    try {
      const r = await consultEvent({ eventId: e.id })
      if (!silencioso) {
        if (r.status === "processado") toast.success(`Processado. Recibo ${r.recibo}`)
        else if (r.status === "aguardando") toast.message("Ainda em processamento no eSocial. Consulte de novo em alguns minutos.")
        else toast.error(`Recusado: [${r.codigo}] ${r.mensagem}`)
      }
      return r.status
    } catch (err: any) {
      if (!silencioso) toast.error(err.message || "Erro ao consultar.")
      return "erro"
    } finally {
      setOcupado(null)
      if (!silencioso) await carregar()
    }
  }

  const consultarTodos = async () => {
    const lista = daEmpresa.filter((e) => grupoDe(e) === "aguardando")
    if (!lista.length) return
    setProgresso({ feitos: 0, total: lista.length, ok: 0, falhas: 0 })
    let ok = 0
    let falhas = 0
    for (let i = 0; i < lista.length; i++) {
      const st = await consultar(lista[i], true)
      if (st === "processado") ok++
      else if (st !== "aguardando") falhas++
      setProgresso({ feitos: i + 1, total: lista.length, ok, falhas })
    }
    await carregar()
    setProgresso(null)
    toast.message(`Consulta concluída: ${ok} processado(s), ${falhas} com erro, ${lista.length - ok - falhas} ainda aguardando.`)
  }

  const regenerar = async (e: EventoRow) => {
    setOcupado(e.id)
    try {
      await regenerateEventXml(e.id)
      toast.success("XML gerado novamente e validado.")
      await carregar()
    } catch (err: any) {
      toast.error(err.errors?.join("\n") || err.message || "Erro ao gerar o XML.")
    } finally {
      setOcupado(null)
    }
  }

  const confirmarExclusao = async () => {
    if (!excluir) return
    const { error } = await db.from("esocial_eventos").delete().eq("id", excluir.id)
    if (error) toast.error(error.message)
    else toast.success("Evento excluído.")
    setExcluir(null)
    await carregar()
  }

  /** Envia os eventos um a um (cada um vira um lote no eSocial). */
  const enviar = async (lista: EventoRow[]) => {
    setProgresso({ feitos: 0, total: lista.length, ok: 0, falhas: 0 })
    let ok = 0
    let falhas = 0
    const erros: string[] = []
    for (let i = 0; i < lista.length; i++) {
      try {
        const r = await transmitEvent({ eventId: lista[i].id })
        if (r.status === "enviado") ok++
        else {
          falhas++
          erros.push(`${lista[i].funcionario?.nome ?? lista[i].id}: ${r.mensagem}`)
        }
      } catch (err: any) {
        falhas++
        erros.push(`${lista[i].funcionario?.nome ?? lista[i].id}: ${err.message}`)
        // Sem certificado ou sem conexão: não adianta continuar
        if (/certificado|conectar|fetch/i.test(err.message || "")) break
      }
      setProgresso({ feitos: i + 1, total: lista.length, ok, falhas })
    }
    setProgresso(null)
    setEnvio(null)
    setSelecionados([])
    await carregar()
    if (ok) toast.success(`${ok} evento(s) enviado(s). Consulte o retorno em alguns minutos.`)
    if (falhas) toast.error(`${falhas} com erro. ${erros.slice(0, 3).join(" · ")}`)
    if (ok) setGrupo("aguardando")
  }

  // -------------------------------------------------------------------------

  const certAte = empresaId ? certValidade[empresaId] : null
  const producao = environment === "production"
  const acoesProps = {
    onDetalhe: setDetalhe,
    onEnviar: (x: EventoRow) => setEnvio([x]),
    onConsultar: (x: EventoRow) => consultar(x),
    onRegenerar: regenerar,
    onBaixar: baixarXml,
    onExcluir: setExcluir,
    onExcluirEsocial: setExcluirEsocial,
    onRetificar: setRetificar,
  }

  return (
    <div className="space-y-6">
      <DashboardHeader title="Eventos SST" subtitle="Gere, envie e acompanhe os eventos de segurança e saúde do trabalho no eSocial.">
        <Button variant="outline" onClick={() => setNovo("lote")}>
          <Layers className="w-4 h-4" /> S-2240 em lote
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>
              <Plus className="w-4 h-4" /> Novo evento <ChevronDown className="w-4 h-4 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            {(["S-2240", "S-2220", "S-2221", "S-2210"] as const).map((t) => (
              <DropdownMenuItem key={t} onClick={() => setNovo(t)} className="flex flex-col items-start gap-0 py-2">
                <span className="font-medium">{t}</span>
                <span className="text-xs text-muted-foreground">{NOMES_EVENTO[t]}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </DashboardHeader>

      {/* Empresa e condições de envio */}
      <section className="bg-card border border-border rounded-xl shadow-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-lg bg-brand-soft text-brand-strong flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" strokeWidth={1.75} />
          </div>
          {empresas.length > 1 ? (
            <Select value={empresaId} onValueChange={setEmpresaId}>
              <SelectTrigger className="w-full max-w-md">
                <SelectValue placeholder="Escolha a empresa" />
              </SelectTrigger>
              <SelectContent>
                {empresas.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.razao_social}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground line-clamp-2">{empresa?.razao_social ?? (carregando ? "Carregando…" : "Nenhuma empresa")}</p>
              {empresa && <p className="text-xs text-muted-foreground tabular-nums">CNPJ {empresa.cnpj}</p>}
            </div>
          )}
        </div>
        <div className={cn("grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-6 text-sm shrink-0 transition-opacity", carregando && "opacity-0")}>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span className="text-muted-foreground">Funcionários ativos</span>
            <span className="font-medium text-foreground tabular-nums">{(ativos[empresaId] ?? 0).toLocaleString("pt-BR")}</span>
          </div>
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-muted-foreground" />
            {certAte ? (
              <span className="text-success font-medium">Certificado até {dataBR(certAte)}</span>
            ) : (
              <Link href="/dashboard/settings" className="text-destructive font-medium hover:underline">
                Sem certificado ativo
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("w-2 h-2 rounded-full", producao ? "bg-destructive" : "bg-info")} />
            <span className={cn("font-medium", producao ? "text-destructive" : "text-info")}>{producao ? "Produção (oficial)" : "Produção restrita (testes)"}</span>
          </div>
        </div>
      </section>

      {/* Situação dos eventos: também são os filtros */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {GRUPOS.map((g) => {
          const Icon = g.icon
          const ativo = grupo === g.id
          return (
            <button
              key={g.id}
              onClick={() => setGrupo(g.id)}
              className={cn(
                "text-left bg-card border rounded-xl p-4 shadow-card transition-colors",
                ativo ? "border-primary ring-1 ring-primary" : "border-border hover:border-input"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-medium text-muted-foreground">{g.titulo}</span>
                <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", g.tom)}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{contagem[g.id].toLocaleString("pt-BR")}</p>
              <p className="text-xs text-muted-foreground mt-0.5 hidden sm:block">{g.descricao}</p>
            </button>
          )
        })}
      </div>

      {/* Lista */}
      <section className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Buscar por trabalhador, CPF, matrícula ou recibo" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger className="w-full sm:w-[230px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os eventos</SelectItem>
                {tiposExistentes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t} · {NOMES_EVENTO[t] ?? ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant={grupo === "historico" ? "default" : "outline"} onClick={() => setGrupo(grupo === "historico" ? "prontos" : "historico")}>
              <History className="w-4 h-4" /> Histórico importado ({contagem.historico})
            </Button>
          </div>
        </div>

        {/* Ações em massa */}
        {(selecionados.length > 0 || (grupo === "aguardando" && contagem.aguardando > 0)) && (
          <div className="px-4 py-3 border-b border-border bg-muted/50 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <p className="text-sm text-foreground">
              {selecionados.length > 0 ? `${selecionados.length} selecionado(s)` : `${contagem.aguardando} evento(s) aguardando retorno do eSocial`}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              {selecionados.length > 0 && (
                <Button size="sm" onClick={() => setEnvio(eventos.filter((e) => selecionados.includes(e.id)))}>
                  <Send className="w-4 h-4" /> Enviar selecionados
                </Button>
              )}
              {grupo === "aguardando" && (
                <Button size="sm" variant="outline" onClick={consultarTodos} disabled={!!progresso}>
                  <RefreshCw className="w-4 h-4" /> Consultar retorno de todos
                </Button>
              )}
              {selecionados.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setSelecionados([])}>
                  Limpar seleção
                </Button>
              )}
            </div>
          </div>
        )}

        {progresso && !envio && (
          <div className="px-4 py-3 border-b border-border">
            <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
              <span>
                Processando {progresso.feitos} de {progresso.total}…
              </span>
              <span>
                {progresso.ok} ok · {progresso.falhas} com erro
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${(progresso.feitos / progresso.total) * 100}%` }} />
            </div>
          </div>
        )}

        {carregando ? (
          <p className="px-6 py-16 text-center text-sm text-muted-foreground">Carregando eventos…</p>
        ) : !filtrados.length ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">Nenhum evento aqui</p>
            <p className="text-sm text-muted-foreground mt-1">
              {grupo === "prontos" ? "Gere um evento novo ou use o S-2240 em lote." : "Ajuste a busca ou escolha outra situação acima."}
            </p>
          </div>
        ) : (
          <>
            {/* Tabela (desktop) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-[0.04em] text-muted-foreground bg-muted/60">
                    {podeSelecionar && (
                      <th className="pl-4 pr-1 py-3 w-8">
                        <Checkbox
                          checked={todosMarcados}
                          onCheckedChange={(v) =>
                            setSelecionados(
                              v ? [...new Set([...selecionados, ...visiveis.map((e) => e.id)])] : selecionados.filter((id) => !visiveis.some((e) => e.id === id))
                            )
                          }
                          aria-label="Selecionar todos da página"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium">Trabalhador</th>
                    <th className="px-3 py-3 font-medium">Evento</th>
                    <th className="px-3 py-3 font-medium">Situação</th>
                    <th className="px-3 py-3 font-medium">Recibo / atualização</th>
                    <th className="px-4 py-3 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visiveis.map((e) => {
                    const st = statusDe(e)
                    return (
                      <tr key={e.id} className={cn("hover:bg-muted/40", selecionados.includes(e.id) && "bg-muted/50")}>
                        {podeSelecionar && (
                          <td className="pl-4 pr-1 py-3">
                            <Checkbox
                              checked={selecionados.includes(e.id)}
                              onCheckedChange={(v) => setSelecionados(v ? [...selecionados, e.id] : selecionados.filter((x) => x !== e.id))}
                              aria-label="Selecionar evento"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button onClick={() => setDetalhe(e)} className="font-medium text-foreground hover:text-brand-strong text-left">
                            {e.funcionario?.nome ?? "—"}
                          </button>
                          <p className="text-xs text-muted-foreground tabular-nums">Matrícula {tag(e.xml_envio, "matricula") ?? "—"}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-foreground">{e.tipo_evento}</p>
                          <p className="text-xs text-muted-foreground">{resumo(e)}</p>
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={st.texto} type={st.tipo} />
                          {e.mensagem_erro && grupoDe(e) === "erros" && (
                            <p className="text-xs text-destructive mt-1 max-w-[260px] truncate" title={e.mensagem_erro}>
                              {e.mensagem_erro}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground tabular-nums">
                          {e.recibo ? <span className="text-foreground">{e.recibo}</span> : e.protocolo ? `Protocolo …${e.protocolo.slice(-10)}` : "—"}
                          <p>{new Date(e.updated_at ?? e.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Acoes e={e} ocupado={ocupado === e.id} {...acoesProps} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Cartões (celular) */}
            <ul className="md:hidden divide-y divide-border">
              {visiveis.map((e) => {
                const st = statusDe(e)
                return (
                  <li key={e.id} className="p-4 flex gap-3">
                    {podeSelecionar && (
                      <Checkbox
                        className="mt-1"
                        checked={selecionados.includes(e.id)}
                        onCheckedChange={(v) => setSelecionados(v ? [...selecionados, e.id] : selecionados.filter((x) => x !== e.id))}
                        aria-label="Selecionar evento"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <button onClick={() => setDetalhe(e)} className="font-medium text-foreground text-left">
                        {e.funcionario?.nome ?? "—"}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {e.tipo_evento} · {resumo(e)}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={st.texto} type={st.tipo} />
                        <Acoes e={e} ocupado={ocupado === e.id} {...acoesProps} />
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {filtrados.length > POR_PAGINA && (
          <div className="px-4 py-3 border-t border-border">
            <Pagination currentPage={pagina} totalPages={totalPaginas} onPageChange={setPagina} itemsPerPage={POR_PAGINA} totalItems={filtrados.length} />
          </div>
        )}
      </section>

      {/* Formulários */}
      {novo === "S-2240" && <EventS2240Modal isOpen onClose={() => setNovo(null)} onCreated={carregar} />}
      {retificar && (
        <EventS2240Modal
          isOpen
          retificarEventoId={retificar.id}
          onClose={() => setRetificar(null)}
          onCreated={() => {
            carregar()
            setGrupo("prontos")
          }}
        />
      )}
      {novo === "S-2220" && <EventS2220Modal isOpen onClose={() => setNovo(null)} onCreated={carregar} />}
      {novo === "S-2221" && <EventS2221Modal isOpen onClose={() => setNovo(null)} onCreated={carregar} />}
      {novo === "S-2210" && <EventS2210Modal isOpen onClose={() => setNovo(null)} onCreated={carregar} />}
      {novo === "lote" && (
        <S2240BatchModal
          isOpen
          onClose={() => setNovo(null)}
          onCreated={() => {
            carregar()
            setGrupo("prontos")
          }}
        />
      )}

      {/* Confirmação de envio */}
      <Modal
        open={!!envio}
        onOpenChange={(o) => !o && !progresso && setEnvio(null)}
        size="md"
        icon={Send}
        tone="brand"
        title={envio && envio.length > 1 ? `Enviar ${envio.length} eventos` : "Enviar evento"}
        description={empresa?.razao_social}
        footer={
          <>
            <Button variant="outline" onClick={() => setEnvio(null)} disabled={!!progresso}>
              Voltar
            </Button>
            <Button onClick={() => envio && enviar(envio)} disabled={!!progresso || !certAte}>
              {progresso ? `Enviando ${progresso.feitos}/${progresso.total}…` : "Confirmar envio"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {producao && (
            <ModalNotice tone="warning" title="Ambiente de produção">
              O envio tem valor oficial no eSocial.
            </ModalNotice>
          )}
          <DetailGrid>
            <DetailItem
              label="Eventos"
              value={envio ? (envio.length === 1 ? `${envio[0].tipo_evento} · ${envio[0].funcionario?.nome ?? ""}` : `${envio.length} eventos`) : null}
              full
            />
            <DetailItem
              label="Certificado digital"
              value={certAte ? <span className="text-success">Ativo até {dataBR(certAte)}</span> : <span className="text-destructive">Nenhum certificado ativo</span>}
              full
            />
          </DetailGrid>
          {envio && <OQueSeraEnviado eventos={envio} />}
          {progresso && (
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${(progresso.feitos / progresso.total) * 100}%` }} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Cada evento é enviado em um lote próprio. Depois de alguns minutos, consulte o retorno em “Aguardando retorno”.
          </p>
        </div>
      </Modal>

      <ConfirmModal
        open={!!excluirEsocial}
        onOpenChange={(o) => !o && setExcluirEsocial(null)}
        icon={Trash2}
        title="Excluir no eSocial"
        description="Gera o evento S-3000, que anula este evento no eSocial. Ele vai para “Prontos para enviar”; o evento só fica excluído depois que você enviar o S-3000 e o eSocial aceitar. Para corrigir dados, prefira Retificar."
        alvo={excluirEsocial ? `${excluirEsocial.tipo_evento} · ${excluirEsocial.funcionario?.nome ?? ""} · recibo ${excluirEsocial.recibo ?? "—"}` : ""}
        confirmLabel="Gerar exclusão (S-3000)"
        onConfirm={async () => {
          if (!excluirEsocial) return
          const res = await fetch(`/api/esocial/events/${excluirEsocial.id}/excluir`, { method: "POST" })
          const body = await res.json().catch(() => null)
          if (!res.ok) toast.error(body?.errors?.join(" ") || body?.error?.message || "Não foi possível gerar a exclusão.")
          else {
            toast.success("Exclusão (S-3000) gerada. Envie-a em “Prontos para enviar”.")
            setGrupo("prontos")
          }
          setExcluirEsocial(null)
          await carregar()
        }}
      />

      <ConfirmModal
        open={!!excluir}
        onOpenChange={(o) => !o && setExcluir(null)}
        icon={Trash2}
        title="Excluir evento"
        description="O evento ainda não foi aceito pelo eSocial e será apagado do sistema."
        alvo={excluir ? `${excluir.tipo_evento} · ${excluir.funcionario?.nome ?? ""}` : ""}
        confirmLabel="Excluir"
        onConfirm={confirmarExclusao}
      />

      <DetalheEvento evento={detalhe} onClose={() => setDetalhe(null)} onBaixar={baixarXml} empresa={empresa?.razao_social ?? ""} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ações de cada evento: a principal depende da situação; as demais ficam no menu
// ---------------------------------------------------------------------------

function Acoes({
  e,
  ocupado,
  onDetalhe,
  onEnviar,
  onConsultar,
  onRegenerar,
  onBaixar,
  onExcluir,
  onExcluirEsocial,
  onRetificar,
}: {
  e: EventoRow
  ocupado: boolean
  onDetalhe: (e: EventoRow) => void
  onEnviar: (e: EventoRow) => void
  onConsultar: (e: EventoRow) => void
  onRegenerar: (e: EventoRow) => void
  onBaixar: (e: EventoRow, t: "envio" | "retorno") => void
  onExcluir: (e: EventoRow) => void
  onExcluirEsocial: (e: EventoRow) => void
  onRetificar: (e: EventoRow) => void
}) {
  // Aceito pelo eSocial e ainda vigente: pode ser retificado ou excluído (S-3000)
  const vigente = e.status === "processado" && !!e.recibo && ["S-2210", "S-2220", "S-2221", "S-2240"].includes(e.tipo_evento)
  const g = grupoDe(e)
  return (
    <div className="flex items-center justify-end gap-1">
      {g === "prontos" && (
        <Button size="sm" onClick={() => onEnviar(e)} disabled={ocupado}>
          <Send className="w-3.5 h-3.5" /> Enviar
        </Button>
      )}
      {g === "erros" && (
        <Button size="sm" variant="outline" onClick={() => onEnviar(e)} disabled={ocupado}>
          <Send className="w-3.5 h-3.5" /> Reenviar
        </Button>
      )}
      {g === "aguardando" && (
        <Button size="sm" variant="outline" onClick={() => onConsultar(e)} disabled={ocupado}>
          <RefreshCw className={cn("w-3.5 h-3.5", ocupado && "animate-spin")} /> Consultar
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={() => onDetalhe(e)}>
            <Eye className="w-4 h-4" /> Ver detalhes
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onBaixar(e, "envio")} disabled={!e.xml_envio}>
            <Download className="w-4 h-4" /> Baixar XML de envio
          </DropdownMenuItem>
          {(e.protocolo || e.recibo) && (
            <DropdownMenuItem onClick={() => onBaixar(e, "retorno")}>
              <Download className="w-4 h-4" /> Baixar XML de retorno
            </DropdownMenuItem>
          )}
          {vigente && (
            <>
              <DropdownMenuSeparator />
              {e.tipo_evento === "S-2240" && (
                <DropdownMenuItem onClick={() => onRetificar(e)}>
                  <FileText className="w-4 h-4" /> Retificar (corrigir)
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onExcluirEsocial(e)} className="text-destructive focus:text-destructive">
                <Trash2 className="w-4 h-4" /> Excluir no eSocial
              </DropdownMenuItem>
            </>
          )}
          {(g === "prontos" || g === "erros") && (
            <>
              <DropdownMenuItem onClick={() => onRegenerar(e)}>
                <FileText className="w-4 h-4" /> Gerar XML de novo
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onExcluir(e)} className="text-destructive focus:text-destructive">
                <Trash2 className="w-4 h-4" /> Excluir
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Detalhes do evento
// ---------------------------------------------------------------------------

function DetalheEvento({
  evento,
  empresa,
  onClose,
  onBaixar,
}: {
  evento: EventoRow | null
  empresa: string
  onClose: () => void
  onBaixar: (e: EventoRow, t: "envio" | "retorno") => void
}) {
  const [retorno, setRetorno] = useState<string | null>(null)
  useEffect(() => {
    setRetorno(null)
    if (!evento || !(evento.protocolo || evento.recibo)) return
    db.from("esocial_eventos")
      .select("xml_retorno")
      .eq("id", evento.id)
      .single()
      .then(({ data }) => setRetorno((data as { xml_retorno: string | null } | null)?.xml_retorno ?? null))
  }, [evento])

  if (!evento) return null
  const st = statusDe(evento)
  return (
    <Modal
      open={!!evento}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      icon={FileText}
      tone="brand"
      title={`${evento.tipo_evento} · ${evento.funcionario?.nome ?? ""}`}
      description={empresa}
      aside={<StatusBadge status={st.texto} type={st.tipo} />}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          {retorno && (
            <Button variant="outline" onClick={() => onBaixar(evento, "retorno")}>
              <Download className="w-4 h-4" /> XML de retorno
            </Button>
          )}
          {evento.xml_envio && (
            <Button onClick={() => onBaixar(evento, "envio")}>
              <Download className="w-4 h-4" /> XML de envio
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-6">
        {evento.recibo && (
          <ModalNotice tone="success" title={evento.origem === "esocial" ? "Evento já registrado no eSocial (importado)" : "Processado pelo eSocial"}>
            Recibo <span className="font-mono break-all">{evento.recibo}</span>
          </ModalNotice>
        )}
        {evento.mensagem_erro && (
          <ModalNotice tone="danger" title="O eSocial não aceitou o evento">
            <span className="whitespace-pre-line break-words">{evento.mensagem_erro}</span>
          </ModalNotice>
        )}
        <DetailSection title="Evento">
          <DetailGrid>
            <DetailItem label="Trabalhador" value={evento.funcionario?.nome} />
            <DetailItem label="Matrícula" value={tag(evento.xml_envio, "matricula")} mono />
            <DetailItem label="Tipo" value={`${evento.tipo_evento} · ${NOMES_EVENTO[evento.tipo_evento] ?? ""}`} />
            <DetailItem label="Resumo" value={resumo(evento)} />
            <DetailItem label="Gerado em" value={new Date(evento.created_at).toLocaleString("pt-BR")} mono />
            <DetailItem label="Protocolo de envio" value={evento.protocolo ? <span className="font-mono break-all">{evento.protocolo}</span> : null} />
          </DetailGrid>
        </DetailSection>
        <ConteudoEvento tipo={evento.tipo_evento} xml={evento.xml_envio} />
        {(evento.xml_envio || retorno) && (
          <details className="group rounded-lg border border-border">
            <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-foreground">Ver XML técnico</summary>
            <div className="space-y-4 px-4 pb-4">
              {evento.xml_envio && (
                <pre className="bg-muted p-4 rounded-lg border border-border text-xs text-muted-foreground overflow-auto max-h-60">
                  <code className="break-all whitespace-pre-wrap font-mono">{evento.xml_envio}</code>
                </pre>
              )}
              {retorno && (
                <>
                  <p className="text-xs font-medium text-muted-foreground">Retorno do eSocial</p>
                  <pre className="bg-muted p-4 rounded-lg border border-border text-xs text-muted-foreground overflow-auto max-h-60">
                    <code className="break-all whitespace-pre-wrap font-mono">{retorno}</code>
                  </pre>
                </>
              )}
            </div>
          </details>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Confirmação de envio: o que será declarado, em linguagem simples
// ---------------------------------------------------------------------------

function OQueSeraEnviado({ eventos }: { eventos: EventoRow[] }) {
  const [aberto, setAberto] = useState(false)
  if (eventos.length === 1) {
    const e = eventos[0]
    return (
      <details className="rounded-lg border border-border" open={aberto} onToggle={(ev) => setAberto((ev.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-foreground">O que será declarado ao eSocial</summary>
        <div className="px-4 pb-4">{aberto && <ConteudoEvento tipo={e.tipo_evento} xml={e.xml_envio} />}</div>
      </details>
    )
  }
  // Vários: agrupa por condição (setor, agentes e responsável)
  const grupos = new Map<string, { texto: string; aviso: boolean; total: number }>()
  for (const e of eventos) {
    if (e.tipo_evento !== "S-2240") {
      const k = e.tipo_evento
      grupos.set(k, { texto: `${e.tipo_evento} · ${resumo(e)}`, aviso: false, total: (grupos.get(k)?.total ?? 0) + 1 })
      continue
    }
    const r = resumoS2240(e.xml_envio)
    const agentes = r?.semAgente ? "sem agente nocivo" : `agentes ${r?.agentes.join(", ") || "—"}`
    const resp = r?.responsaveis.map((x) => x.orgao ?? `CPF ${x.cpf ?? "—"}`).join(", ") || "sem responsável"
    const k = `${r?.setor}|${agentes}|${resp}`
    grupos.set(k, {
      texto: `${r?.setor ?? "—"} · ${agentes} · responsável ${resp}`,
      aviso: !r?.semAgente && !!r?.responsaveis.some((x) => !x.orgao),
      total: (grupos.get(k)?.total ?? 0) + 1,
    })
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">O que será declarado</p>
      <ul className="divide-y divide-border rounded-lg border border-border bg-card max-h-56 overflow-y-auto">
        {[...grupos.values()]
          .sort((a, b) => b.total - a.total)
          .map((g) => (
            <li key={g.texto} className="px-4 py-2.5 flex items-start gap-3 text-sm">
              <span className="tabular-nums font-semibold text-foreground w-10 shrink-0">{g.total}</span>
              <span className={cn("min-w-0", g.aviso ? "text-warning" : "text-foreground")}>{g.texto}</span>
            </li>
          ))}
      </ul>
      <p className="text-xs text-muted-foreground">Abra um evento (Ver detalhes) para conferir tudo o que ele declara.</p>
    </div>
  )
}
