"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Layers, Search, CheckCircle2, Repeat, ShieldOff, Copy, ChevronDown, ChevronRight, AlertTriangle, Boxes, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Modal, ModalNotice } from "@/components/ui/modal"
import { db } from "@/lib/data-client"
import { Choice, Field } from "./esocial-form-parts"
import { cn } from "@/lib/utils"

interface Props {
  isOpen: boolean
  onClose: () => void
  onCreated?: () => void
}

interface Pendente {
  id: string // vínculo
  funcionarioId: string
  nome: string
  cpf: string
  matricula: string
  cargo: string | null
  dataAdmissao: string | null
  anterior: { exposicaoId: string; setor: string; agentes: string; dtIni: string } | null
}

interface Modelo {
  exposicaoId: string
  setor: string
  atividade: string
  agentes: string
  total: number
}

interface Ambiente {
  id: string
  nome: string
  dsc_setor: string
}

interface Responsavel {
  id: string
  nome: string
  cpf: string
  ide_oc: string | null
  nr_oc: string | null
  uf_oc: string | null
}

interface Resultado {
  gerados: number
  falhas: { vinculoId: string; nome: string; erros: string[] }[]
}

interface GheResumo {
  id: string
  nome: string
  cargos: string[]
  agentes: string
}

type Origem = "semAgente" | "modelo" | "ghe"

const PASSOS = ["Quem", "Como", "Conferir"] as const
const AUSENCIA = "09.01.001"

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")
const chaveCargo = (c: string | null | undefined) =>
  (c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase()
const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

export default function S2240BatchModal({ isOpen, onClose, onCreated }: Props) {
  const [empresas, setEmpresas] = useState<{ id: string; razao_social: string }[]>([])
  const [empresaId, setEmpresaId] = useState("")
  const [pendentes, setPendentes] = useState<Pendente[]>([])
  const [modelos, setModelos] = useState<Modelo[]>([])
  const [ghes, setGhes] = useState<GheResumo[]>([])
  const [ambientes, setAmbientes] = useState<Ambiente[]>([])
  const [responsaveis, setResponsaveis] = useState<Responsavel[]>([])
  const [responsavelId, setResponsavelId] = useState("")
  const [dataMinima, setDataMinima] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const [passo, setPasso] = useState(0)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState("")
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  const [repetirAnterior, setRepetirAnterior] = useState(true)
  const [origem, setOrigem] = useState<Origem>("semAgente")
  const [ambienteId, setAmbienteId] = useState("")
  const [atividadeModo, setAtividadeModo] = useState<"cargo" | "texto">("cargo")
  const [atividadeTexto, setAtividadeTexto] = useState("")
  const [modeloId, setModeloId] = useState("")
  const [dataModo, setDataModo] = useState<"admissao" | "fixa">("admissao")
  const [dataFixa, setDataFixa] = useState("")

  const [gerando, setGerando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  // Empresas: com uma só, ela já vem escolhida
  useEffect(() => {
    if (!isOpen) return
    db.from("empresas")
      .select("id, razao_social")
      .order("razao_social")
      .then(({ data }) => {
        const lista = data || []
        setEmpresas(lista)
        if (lista.length === 1) setEmpresaId(lista[0].id)
      })
  }, [isOpen])

  const carregar = async (id: string) => {
    setCarregando(true)
    setErro(null)
    try {
      const res = await fetch(`/api/esocial/s2240/lote?empresaId=${id}`)
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error?.message || "Erro ao carregar os trabalhadores.")
      setPendentes(body.pendentes)
      setModelos(body.modelos)
      setGhes(body.ghes ?? [])
      setAmbientes(body.ambientes ?? [])
      setResponsaveis(body.responsaveis ?? [])
      setResponsavelId((body.responsaveis ?? [])[0]?.id ?? "")
      setDataMinima(body.dataMinimaSugerida ?? null)
      setSelecionados(new Set(body.pendentes.map((p: Pendente) => p.id)))
      setModeloId(body.modelos[0]?.exposicaoId ?? "")
      setAmbienteId((body.ambientes ?? [])[0]?.id ?? "")
      // Sem modelos, o caminho é "sem agente nocivo"; com modelo "sem agente" existente, ele é sugerido
      const modeloSemAgente = (body.modelos as Modelo[]).find((m) => m.agentes === AUSENCIA)
      // Com GHEs cadastrados, o padrão é cada um receber o GHE do seu cargo
      setOrigem((body.ghes ?? []).length ? "ghe" : body.modelos.length && !modeloSemAgente ? "modelo" : "semAgente")
    } catch (err: any) {
      setErro(err.message)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (isOpen && empresaId) carregar(empresaId)
  }, [isOpen, empresaId])

  const reiniciar = () => {
    setPasso(0)
    setResultado(null)
    setBusca("")
    setErro(null)
  }

  const fechar = () => {
    if (gerando) return
    reiniciar()
    setPendentes([])
    setEmpresaId("")
    onClose()
  }

  // ---------------------------------------------------------------------------
  // Passo 1: quem
  // ---------------------------------------------------------------------------

  const grupos = useMemo(() => {
    const q = norm(busca.trim())
    const mapa = new Map<string, Pendente[]>()
    for (const p of pendentes) {
      if (q && !norm(`${p.nome} ${p.cpf} ${p.matricula} ${p.cargo ?? ""}`).includes(q)) continue
      const chave = p.cargo?.trim() || "Sem cargo informado"
      mapa.set(chave, [...(mapa.get(chave) ?? []), p])
    }
    return [...mapa.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [pendentes, busca])

  const alternar = (ids: string[], marcar: boolean) => {
    const next = new Set(selecionados)
    for (const id of ids) marcar ? next.add(id) : next.delete(id)
    setSelecionados(next)
  }

  const escolhidos = pendentes.filter((p) => selecionados.has(p.id))
  const comAnterior = escolhidos.filter((p) => p.anterior)
  const precisamDeOrigem = escolhidos.filter((p) => !(repetirAnterior && p.anterior))

  // GHE de cada cargo (mesma normalização do servidor)
  const gheDoCargo = useMemo(() => {
    const mapa = new Map<string, GheResumo>()
    for (const g of ghes) for (const c of g.cargos) mapa.set(chaveCargo(c), g)
    return mapa
  }, [ghes])
  const gheDe = (p: Pendente) => gheDoCargo.get(chaveCargo(p.cargo))
  const semGhe = origem === "ghe" ? precisamDeOrigem.filter((p) => !gheDe(p)) : []

  // ---------------------------------------------------------------------------
  // Passo 2: como
  // ---------------------------------------------------------------------------

  const inicioDe = (p: Pendente) => {
    let d = dataModo === "fixa" ? dataFixa : p.dataAdmissao?.slice(0, 10) ?? ""
    if (p.dataAdmissao && d < p.dataAdmissao.slice(0, 10)) d = p.dataAdmissao.slice(0, 10)
    if (dataMinima && d < dataMinima) d = dataMinima
    return d
  }

  const comoDe = (p: Pendente) => {
    if (repetirAnterior && p.anterior) return { icone: Repeat, texto: `Repete o anterior (${p.anterior.setor})` }
    if (origem === "ghe") {
      const g = gheDe(p)
      return g ? { icone: Boxes, texto: g.nome } : { icone: XCircle, texto: "Cargo sem GHE: não será gerado" }
    }
    if (origem === "semAgente") return { icone: ShieldOff, texto: "Sem agente nocivo" }
    const m = modelos.find((x) => x.exposicaoId === modeloId)
    return { icone: Copy, texto: m ? `Como ${m.setor}` : "Modelo" }
  }

  const problemasPasso2 = (): string | null => {
    if (precisamDeOrigem.length) {
      if (origem === "semAgente" && !ambienteId) return "Escolha o ambiente de trabalho."
      if (origem === "semAgente" && atividadeModo === "texto" && !atividadeTexto.trim()) return "Descreva as atividades."
      if (origem === "semAgente" && !responsavelId) return "Escolha o responsável técnico (o eSocial exige mesmo sem agente nocivo)."
      if (origem === "modelo" && !modeloId) return "Escolha o S-2240 que servirá de modelo."
      if (origem === "ghe" && semGhe.length === precisamDeOrigem.length) return "Nenhum dos cargos escolhidos está em um GHE."
    }
    if (dataModo === "fixa" && !dataFixa) return "Informe a data de início."
    return null
  }

  // ---------------------------------------------------------------------------
  // Gerar
  // ---------------------------------------------------------------------------

  const gerar = async () => {
    setGerando(true)
    setErro(null)
    try {
      const res = await fetch("/api/esocial/s2240/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empresaId,
          // Quem está sem GHE fica de fora (a tela já avisou)
          vinculoIds: escolhidos.filter((p) => !semGhe.includes(p)).map((p) => p.id),
          copiarAnterior: repetirAnterior,
          porGhe: origem === "ghe",
          modeloExposicaoId: origem === "modelo" ? modeloId || null : null,
          semAgente:
            origem === "semAgente"
              ? { ambienteId, atividade: atividadeModo === "texto" ? atividadeTexto : null, responsavelIds: responsavelId ? [responsavelId] : [] }
              : null,
          dataInicio: dataModo === "fixa" ? { tipo: "fixa", data: dataFixa } : { tipo: "admissao" },
          dataMinima,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error?.message || "Erro ao gerar o lote.")
      setResultado(body)
      onCreated?.()
    } catch (err: any) {
      setErro(err.message)
    } finally {
      setGerando(false)
    }
  }

  // ---------------------------------------------------------------------------
  // Rodapé por passo
  // ---------------------------------------------------------------------------

  const rodape = resultado ? (
    <>
      <Button
        variant="outline"
        onClick={() => {
          reiniciar()
          carregar(empresaId)
        }}
      >
        Gerar outro lote
      </Button>
      <Button onClick={fechar}>Ver eventos para enviar</Button>
    </>
  ) : !pendentes.length ? (
    <Button onClick={fechar}>Fechar</Button>
  ) : (
    <>
      <Button variant="outline" onClick={() => (passo === 0 ? fechar() : setPasso(passo - 1))} disabled={gerando}>
        {passo === 0 ? "Cancelar" : "Voltar"}
      </Button>
      {passo < 2 ? (
        <Button
          onClick={() => {
            const p = passo === 1 ? problemasPasso2() : null
            if (p) return setErro(p)
            setErro(null)
            setPasso(passo + 1)
          }}
          disabled={!escolhidos.length}
        >
          Continuar
        </Button>
      ) : (
        <Button onClick={gerar} disabled={gerando}>
          {gerando ? "Gerando…" : `Gerar ${escolhidos.length - semGhe.length} S-2240`}
        </Button>
      )}
    </>
  )

  return (
    <Modal
      open={isOpen}
      onOpenChange={(o) => !o && fechar()}
      size="xl"
      icon={Layers}
      tone="brand"
      title="Gerar S-2240 em lote"
      description="Para os trabalhadores ativos que ainda não têm S-2240. Os eventos ficam prontos para enviar; nada é enviado agora."
      footer={rodape}
    >
      <div className="space-y-5">
        {empresas.length > 1 && !resultado && (
          <Field label="Empresa">
            <Choice value={empresaId} onChange={(v) => { reiniciar(); setEmpresaId(v) }} options={empresas.map((e) => [e.id, e.razao_social] as const)} placeholder="Escolha a empresa" />
          </Field>
        )}

        {!resultado && pendentes.length > 0 && <Passos atual={passo} />}

        {erro && <ModalNotice tone="danger">{erro}</ModalNotice>}

        {carregando ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Carregando trabalhadores…</p>
        ) : resultado ? (
          <ResultadoLote resultado={resultado} />
        ) : !empresaId ? null : !pendentes.length ? (
          <div className="py-10 text-center">
            <CheckCircle2 className="w-10 h-10 text-success mx-auto mb-3" strokeWidth={1.5} />
            <p className="text-sm font-medium text-foreground">Todos os trabalhadores ativos já têm S-2240</p>
            <p className="text-sm text-muted-foreground mt-1">Não há nada para gerar em lote agora.</p>
          </div>
        ) : passo === 0 ? (
          // ------------------------------- Passo 1 -------------------------------
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
              <p className="text-sm text-foreground">
                <strong>{pendentes.length}</strong> vínculo(s) ativo(s) sem S-2240 ·{" "}
                <strong>{selecionados.size}</strong> selecionado(s)
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setSelecionados(new Set(pendentes.map((p) => p.id)))}>
                  Marcar todos
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelecionados(new Set())}>
                  Desmarcar
                </Button>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, CPF, matrícula ou cargo" className="pl-9" />
            </div>
            <p className="text-xs text-muted-foreground">
              Os trabalhadores estão agrupados por cargo. Marque os grupos que têm a mesma condição de trabalho e gere um lote para cada condição.
            </p>
            <ul className="rounded-lg border border-border divide-y divide-border bg-card">
              {grupos.map(([cargo, lista]) => {
                const ids = lista.map((p) => p.id)
                const marcados = ids.filter((id) => selecionados.has(id)).length
                const aberto = abertos.has(cargo) || !!busca.trim()
                return (
                  <li key={cargo}>
                    <div className="flex items-center gap-3 px-4 py-3">
                      <Checkbox
                        checked={marcados === ids.length ? true : marcados ? "indeterminate" : false}
                        onCheckedChange={(v) => alternar(ids, !!v)}
                        aria-label={`Selecionar ${cargo}`}
                      />
                      <button
                        type="button"
                        className="flex-1 min-w-0 flex items-center gap-2 text-left"
                        onClick={() => {
                          const n = new Set(abertos)
                          n.has(cargo) ? n.delete(cargo) : n.add(cargo)
                          setAbertos(n)
                        }}
                      >
                        {aberto ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                        <span className="text-sm font-medium text-foreground truncate">{cargo}</span>
                      </button>
                      <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                        {marcados}/{ids.length}
                      </span>
                    </div>
                    {aberto && (
                      <ul className="bg-muted/30 border-t border-border">
                        {lista.map((p) => (
                          <li key={p.id} className="flex items-center gap-3 pl-11 pr-4 py-2">
                            <Checkbox checked={selecionados.has(p.id)} onCheckedChange={(v) => alternar([p.id], !!v)} aria-label={`Selecionar ${p.nome}`} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-foreground truncate">{p.nome}</p>
                              <p className="text-xs text-muted-foreground">
                                Matrícula {p.matricula} · admissão {dataBR(p.dataAdmissao)}
                              </p>
                            </div>
                            {p.anterior && (
                              <span className="hidden sm:inline-flex items-center gap-1 text-xs text-info shrink-0">
                                <Repeat className="w-3.5 h-3.5" /> já teve S-2240
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : passo === 1 ? (
          // ------------------------------- Passo 2 -------------------------------
          <div className="space-y-6">
            {comAnterior.length > 0 && (
              <label className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 cursor-pointer">
                <Checkbox checked={repetirAnterior} onCheckedChange={(v) => setRepetirAnterior(!!v)} className="mt-0.5" />
                <span>
                  <span className="text-sm font-medium text-foreground">
                    Repetir o S-2240 anterior para quem já teve ({comAnterior.length})
                  </span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Readmitidos ou com outro vínculo: usa o mesmo ambiente, atividade e agentes do último S-2240 deles.
                  </span>
                </span>
              </label>
            )}

            {precisamDeOrigem.length > 0 ? (
              <section className="space-y-3">
                <p className="text-sm font-medium text-foreground">
                  Qual a condição de trabalho dos outros {precisamDeOrigem.length}?
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ghes.length > 0 && (
                    <Opcao
                      ativo={origem === "ghe"}
                      onClick={() => setOrigem("ghe")}
                      icone={Boxes}
                      titulo="Pelo GHE do cargo"
                      texto="Cada trabalhador recebe a condição do GHE em que o seu cargo está."
                    />
                  )}
                  <Opcao
                    ativo={origem === "semAgente"}
                    onClick={() => setOrigem("semAgente")}
                    icone={ShieldOff}
                    titulo="Sem exposição a agente nocivo"
                    texto="Atividades administrativas ou sem risco físico, químico ou biológico (código 09.01.001)."
                  />
                  <Opcao
                    ativo={origem === "modelo"}
                    onClick={() => setOrigem("modelo")}
                    icone={Copy}
                    titulo="Igual a um S-2240 já existente"
                    texto="Copia ambiente, atividades, agentes e responsável de um evento já registrado."
                    desabilitado={!modelos.length}
                  />
                </div>

                {origem === "ghe" ? (
                  <div className="space-y-3 rounded-lg bg-muted/40 p-4">
                    <ul className="space-y-1 text-sm">
                      {ghes.map((g) => {
                        const n = precisamDeOrigem.filter((p) => gheDe(p)?.id === g.id).length
                        return n ? (
                          <li key={g.id} className="flex justify-between gap-3">
                            <span>{g.nome} <span className="text-xs text-muted-foreground">({g.agentes === AUSENCIA ? "sem agente nocivo" : g.agentes})</span></span>
                            <span className="tabular-nums">{n}</span>
                          </li>
                        ) : null
                      })}
                    </ul>
                    {semGhe.length > 0 && (
                      <ModalNotice tone="warning">
                        {semGhe.length} trabalhador(es) com cargo fora de qualquer GHE não terão S-2240 gerado agora:{" "}
                        {[...new Set(semGhe.map((p) => p.cargo?.trim() || "sem cargo"))].slice(0, 5).join(", ")}
                        {new Set(semGhe.map((p) => p.cargo)).size > 5 ? "…" : ""}.{" "}
                        <Link href={`/empresa/${empresaId}/ghe`} className="underline font-medium">Ajustar os GHEs</Link>
                      </ModalNotice>
                    )}
                  </div>
                ) : origem === "semAgente" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg bg-muted/40 p-4">
                    <Field label="Ambiente de trabalho *">
                      {ambientes.length ? (
                        <Choice
                          value={ambienteId}
                          onChange={setAmbienteId}
                          options={ambientes.map((a) => [a.id, a.nome === a.dsc_setor ? a.nome : `${a.nome} · ${a.dsc_setor}`] as const)}
                        />
                      ) : (
                        <p className="text-sm text-warning">
                          Nenhum ambiente cadastrado.{" "}
                          <Link href={`/empresa/${empresaId}/ambientes`} className="underline font-medium">
                            Cadastre em Ambientes e responsáveis
                          </Link>
                          .
                        </p>
                      )}
                    </Field>
                    <Field label="Atividades desempenhadas *">
                      <Choice
                        value={atividadeModo}
                        onChange={(v) => setAtividadeModo(v as "cargo" | "texto")}
                        options={[
                          ["cargo", "Usar o cargo de cada trabalhador"],
                          ["texto", "Escrever uma descrição para todos"],
                        ]}
                      />
                    </Field>
                    <Field label="Responsável técnico *" className="md:col-span-2">
                      {responsaveis.length ? (
                        <Choice
                          value={responsavelId}
                          onChange={setResponsavelId}
                          options={responsaveis.map(
                            (r) =>
                              [
                                r.id,
                                `${/^Respons[aá]vel CPF/i.test(r.nome) ? `CPF ${r.cpf}` : r.nome}${r.nr_oc ? ` · ${r.ide_oc === "1" ? "CRM" : r.ide_oc === "4" ? "CREA" : "Conselho"} ${r.nr_oc}/${r.uf_oc}` : ""}`,
                              ] as const
                          )}
                        />
                      ) : (
                        <p className="text-sm text-warning">
                          Nenhum responsável cadastrado.{" "}
                          <Link href={`/empresa/${empresaId}/ambientes`} className="underline font-medium">
                            Cadastre em Ambientes e responsáveis
                          </Link>
                          .
                        </p>
                      )}
                    </Field>
                    {atividadeModo === "cargo" ? (
                      <p className="md:col-span-2 text-xs text-muted-foreground">
                        Exemplo: “Exercer as atribuições do cargo de {(precisamDeOrigem[0]?.cargo ?? "agente administrativo").toLowerCase()}.”
                      </p>
                    ) : (
                      <Field label="Descrição" className="md:col-span-2">
                        <Textarea value={atividadeTexto} onChange={(e) => setAtividadeTexto(e.target.value)} maxLength={999} placeholder="Ex.: Realizar atendimento ao público, organizar documentos…" />
                      </Field>
                    )}
                  </div>
                ) : (
                  <ul className="space-y-2 max-h-72 overflow-y-auto">
                    {modelos.map((m) => (
                      <li key={m.exposicaoId}>
                        <button
                          type="button"
                          onClick={() => setModeloId(m.exposicaoId)}
                          className={cn(
                            "w-full text-left rounded-lg border p-3 transition-colors",
                            modeloId === m.exposicaoId ? "border-primary ring-1 ring-primary bg-card" : "border-border bg-card hover:border-input"
                          )}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-foreground">{m.setor}</span>
                            <span className="text-xs text-muted-foreground shrink-0">usado {m.total}x</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {m.agentes === AUSENCIA ? "Sem agente nocivo" : `Agentes: ${m.agentes || "—"}`}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{m.atividade}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : (
              <ModalNotice tone="info">Todos os selecionados vão repetir o S-2240 anterior.</ModalNotice>
            )}

            <section className="space-y-3">
              <p className="text-sm font-medium text-foreground">A partir de quando?</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Início da condição">
                  <Choice
                    value={dataModo}
                    onChange={(v) => setDataModo(v as "admissao" | "fixa")}
                    options={[
                      ["admissao", "Data de admissão de cada um"],
                      ["fixa", "Uma data para todos"],
                    ]}
                  />
                </Field>
                {dataModo === "fixa" && (
                  <Field label="Data">
                    <Input type="date" value={dataFixa} onChange={(e) => setDataFixa(e.target.value)} />
                  </Field>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                A data nunca fica antes da admissão
                {dataMinima ? ` nem antes de ${dataBR(dataMinima)}, início das obrigações de SST da empresa no eSocial` : ""}.
              </p>
            </section>
          </div>
        ) : (
          // ------------------------------- Passo 3 -------------------------------
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Resumo numero={escolhidos.length - semGhe.length} texto="eventos serão gerados" />
              <Resumo numero={escolhidos.length - precisamDeOrigem.length} texto="repetem o S-2240 anterior" />
              <Resumo
                numero={precisamDeOrigem.length - semGhe.length}
                texto={origem === "ghe" ? "pelo GHE do cargo" : origem === "semAgente" ? "sem agente nocivo" : "copiados do modelo"}
              />
            </div>
            <ModalNotice tone="warning" title="Confira antes de gerar">
              O S-2240 declara a exposição real de cada trabalhador. Os eventos ficam em “Prontos para enviar” e podem ser excluídos
              antes do envio.
            </ModalNotice>
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-left text-xs uppercase tracking-[0.04em] text-muted-foreground sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Trabalhador</th>
                      <th className="px-3 py-2.5 font-medium hidden sm:table-cell">Início</th>
                      <th className="px-4 py-2.5 font-medium">Condição</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card">
                    {escolhidos.map((p) => {
                      const c = comoDe(p)
                      const Icone = c.icone
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5">
                            <p className="text-foreground">{p.nome}</p>
                            <p className="text-xs text-muted-foreground">
                              Matrícula {p.matricula}
                              <span className="sm:hidden"> · início {dataBR(inicioDe(p))}</span>
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground tabular-nums hidden sm:table-cell">{dataBR(inicioDe(p))}</td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
                              <Icone className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> {c.texto}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------

function Passos({ atual }: { atual: number }) {
  return (
    <ol className="flex items-center gap-2">
      {PASSOS.map((p, i) => (
        <li key={p} className="flex items-center gap-2 flex-1 min-w-0">
          <span
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0",
              i < atual ? "bg-success/15 text-success" : i === atual ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            )}
          >
            {i < atual ? "✓" : i + 1}
          </span>
          <span className={cn("text-sm truncate", i === atual ? "font-medium text-foreground" : "text-muted-foreground")}>{p}</span>
          {i < PASSOS.length - 1 && <span className="flex-1 h-px bg-border min-w-4" />}
        </li>
      ))}
    </ol>
  )
}

function Opcao({
  ativo,
  onClick,
  icone: Icone,
  titulo,
  texto,
  desabilitado,
}: {
  ativo: boolean
  onClick: () => void
  icone: typeof Layers
  titulo: string
  texto: string
  desabilitado?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desabilitado}
      className={cn(
        "text-left rounded-lg border p-4 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
        ativo ? "border-primary ring-1 ring-primary bg-card" : "border-border bg-card hover:border-input"
      )}
    >
      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Icone className="w-4 h-4 text-brand-strong" /> {titulo}
      </span>
      <span className="block text-xs text-muted-foreground mt-1 leading-relaxed">{texto}</span>
    </button>
  )
}

function Resumo({ numero, texto }: { numero: number; texto: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-2xl font-semibold tabular-nums text-foreground">{numero}</p>
      <p className="text-xs text-muted-foreground">{texto}</p>
    </div>
  )
}

function ResultadoLote({ resultado }: { resultado: Resultado }) {
  return (
    <div className="space-y-4">
      <div className="py-6 text-center">
        <CheckCircle2 className="w-12 h-12 text-success mx-auto mb-3" strokeWidth={1.5} />
        <p className="text-lg font-semibold text-foreground">{resultado.gerados} S-2240 gerado(s)</p>
        <p className="text-sm text-muted-foreground mt-1">Eles estão em “Prontos para enviar”. Nada foi enviado ao eSocial ainda.</p>
      </div>
      {resultado.falhas.length > 0 && (
        <ModalNotice tone="warning" title={`${resultado.falhas.length} não foram gerados`}>
          <ul className="mt-1 space-y-1 max-h-48 overflow-y-auto">
            {resultado.falhas.map((f) => (
              <li key={f.vinculoId} className="flex gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  <strong>{f.nome || f.vinculoId}</strong>: {f.erros.join("; ")}
                </span>
              </li>
            ))}
          </ul>
        </ModalNotice>
      )}
    </div>
  )
}
