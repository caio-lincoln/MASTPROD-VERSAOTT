"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Boxes, Copy, Pencil, Plus, Trash2, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Modal, ModalNotice } from "@/components/ui/modal"
import { DashboardHeader } from "@/components/visual-components"
import { Ajuda, Choice, Field, SIM_NAO, TabelaInput, TextInput } from "@/components/esocial-form-parts"
import { REQUISITOS_EPI, UNIDADES } from "@/components/event-s2240-modal"
import { EXIGE_DSC_AGENTE, EXIGE_LIM_TOL } from "@/lib/esocial/events/S-2240/validator"

/**
 * GHE: grupos de cargos com a mesma condição de trabalho (ambiente, atividades, agentes e
 * proteção). No S-2240 em lote, cada trabalhador recebe o GHE do seu cargo.
 */

type SN = "S" | "N" | ""
type Req = (typeof REQUISITOS_EPI)[number][0]

interface Agente {
  codAgNoc: string
  dscAgNoc?: string | null
  tpAval?: "1" | "2" | null
  intConc?: number | null
  limTol?: number | null
  unMed?: number | null
  tecMedicao?: string | null
  nrProcJud?: string | null
  utilizEPC?: "0" | "1" | "2" | null
  eficEpc?: "S" | "N" | null
  utilizEPI?: "0" | "1" | "2" | null
  eficEpi?: "S" | "N" | null
  epis?: string[]
  epiCompl?: Record<Req, "S" | "N"> | null
}

interface Ghe {
  id?: string
  nome: string
  descricao: string | null
  ambienteId: string
  dscAtivDes: string
  obsCompl: string | null
  cargos: string[]
  responsavelIds: string[]
  agentes: Agente[]
  ativo: boolean
}

interface AgenteForm {
  codAgNoc: string
  dscAgNoc: string
  tpAval: "1" | "2" | ""
  intConc: string
  limTol: string
  unMed: string
  tecMedicao: string
  nrProcJud: string
  utilizEPC: "0" | "1" | "2" | ""
  eficEpc: SN
  utilizEPI: "0" | "1" | "2" | ""
  eficEpi: SN
  epis: string
  epiCompl: Record<Req, SN>
}

interface Dados {
  ghes: Ghe[]
  cargos: { cargo: string; total: number }[]
  modelos: { exposicaoId: string; setor: string; atividade: string; agentes: string; total: number }[]
  ambientes: { id: string; nome: string; dsc_setor: string; ativo: boolean }[]
  responsaveis: { id: string; nome: string; cpf: string; ide_oc: string | null; nr_oc: string | null; uf_oc: string | null; ativo: boolean }[]
}

const AUSENCIA = "09.01.001"
const REQ_VAZIO = Object.fromEntries(REQUISITOS_EPI.map(([k]) => [k, "S"])) as Record<Req, SN>
const chave = (c: string) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase()
const numBR = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","))
const num = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : null)

const agenteVazio = (codigo = ""): AgenteForm => ({
  codAgNoc: codigo,
  dscAgNoc: "",
  tpAval: "",
  intConc: "",
  limTol: "",
  unMed: "",
  tecMedicao: "",
  nrProcJud: "",
  utilizEPC: "",
  eficEpc: "",
  utilizEPI: "",
  eficEpi: "",
  epis: "",
  epiCompl: { ...REQ_VAZIO },
})

const paraForm = (a: Agente): AgenteForm => ({
  codAgNoc: a.codAgNoc,
  dscAgNoc: a.dscAgNoc ?? "",
  tpAval: a.tpAval ?? "",
  intConc: numBR(a.intConc),
  limTol: numBR(a.limTol),
  unMed: a.unMed ? String(a.unMed) : "",
  tecMedicao: a.tecMedicao ?? "",
  nrProcJud: a.nrProcJud ?? "",
  utilizEPC: a.utilizEPC ?? "",
  eficEpc: a.eficEpc ?? "",
  utilizEPI: a.utilizEPI ?? "",
  eficEpi: a.eficEpi ?? "",
  epis: (a.epis ?? []).join(", "),
  epiCompl: a.epiCompl ? { ...REQ_VAZIO, ...a.epiCompl } : { ...REQ_VAZIO },
})

function deForm(a: AgenteForm): Agente {
  if (a.codAgNoc === AUSENCIA) return { codAgNoc: AUSENCIA }
  const quanti = a.tpAval === "1"
  const usaEpi = a.utilizEPI === "2"
  return {
    codAgNoc: a.codAgNoc,
    dscAgNoc: a.dscAgNoc.trim() || null,
    tpAval: a.tpAval || null,
    intConc: quanti ? num(a.intConc) : null,
    limTol: quanti && EXIGE_LIM_TOL.includes(a.codAgNoc) ? num(a.limTol) : null,
    unMed: quanti && a.unMed ? Number(a.unMed) : null,
    tecMedicao: quanti ? a.tecMedicao.trim() || null : null,
    nrProcJud: a.codAgNoc === "05.01.001" ? a.nrProcJud.trim() || null : null,
    utilizEPC: a.utilizEPC || null,
    eficEpc: a.utilizEPC === "2" ? (a.eficEpc as "S" | "N") || null : null,
    utilizEPI: a.utilizEPI || null,
    eficEpi: usaEpi ? (a.eficEpi as "S" | "N") || null : null,
    epis: usaEpi ? a.epis.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean) : [],
    epiCompl: usaEpi ? (a.epiCompl as Record<Req, "S" | "N">) : null,
  }
}

/** O que falta em um agente para o S-2240 aceitar (mesmas regras do formulário individual). */
function faltasAgente(a: AgenteForm): string[] {
  if (!a.codAgNoc || a.codAgNoc === AUSENCIA) return a.codAgNoc ? [] : ["código"]
  const f: string[] = []
  if (EXIGE_DSC_AGENTE.includes(a.codAgNoc) && !a.dscAgNoc.trim()) f.push("descrição")
  if (!a.tpAval) f.push("tipo de avaliação")
  if (a.tpAval === "1") {
    if (!a.intConc.trim()) f.push("valor medido")
    if (!a.unMed) f.push("unidade")
    if (!a.tecMedicao.trim()) f.push("técnica de medição")
    if (EXIGE_LIM_TOL.includes(a.codAgNoc) && !a.limTol.trim()) f.push("limite de tolerância")
  }
  if (a.codAgNoc === "05.01.001" && !a.nrProcJud.trim()) f.push("nº do processo")
  if (!a.utilizEPC) f.push("EPC")
  if (a.utilizEPC === "2" && !a.eficEpc) f.push("eficácia do EPC")
  if (!a.utilizEPI) f.push("EPI")
  if (a.utilizEPI === "2") {
    if (!a.eficEpi) f.push("eficácia do EPI")
    if (!a.epis.trim()) f.push("CA dos EPIs")
  }
  return f
}

const novoGhe = (): Ghe => ({ nome: "", descricao: "", ambienteId: "", dscAtivDes: "", obsCompl: "", cargos: [], responsavelIds: [], agentes: [], ativo: true })

export default function GhePage() {
  const { empresaId } = useParams<{ empresaId: string }>()
  const [dados, setDados] = useState<Dados | null>(null)
  const [edit, setEdit] = useState<Ghe | null>(null)
  const [agentes, setAgentes] = useState<AgenteForm[]>([])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [excluir, setExcluir] = useState<Ghe | null>(null)

  const carregar = useCallback(async () => {
    const res = await fetch(`/api/ghes?empresaId=${empresaId}`)
    const body = await res.json()
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao carregar os GHEs.")
    setDados(body)
  }, [empresaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  const abrir = (g: Ghe) => {
    setErro(null)
    setEdit({ ...g, cargos: [...g.cargos], responsavelIds: [...g.responsavelIds] })
    setAgentes(g.agentes.length ? g.agentes.map(paraForm) : [agenteVazio()])
  }

  const copiarDe = async (exposicaoId: string) => {
    if (!edit) return
    const res = await fetch(`/api/ghes?empresaId=${empresaId}&exposicaoId=${exposicaoId}`)
    const m = await res.json()
    if (!res.ok) return toast.error(m?.error?.message || "Não foi possível copiar.")
    setEdit({ ...edit, ambienteId: m.ambienteId, dscAtivDes: m.dscAtivDes, obsCompl: m.obsCompl ?? "", responsavelIds: m.responsavelIds })
    setAgentes((m.agentes as Agente[]).map(paraForm))
    toast.success("Ambiente, atividades, agentes e responsáveis copiados. Confira e salve.")
  }

  // Cargo -> GHE que já o usa (para mostrar e bloquear no editor)
  const dono = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const g of dados?.ghes ?? []) if (g.ativo && g.id !== edit?.id) for (const c of g.cargos) mapa.set(chave(c), g.nome)
    return mapa
  }, [dados, edit?.id])

  const trabalhadoresDe = (g: Ghe) => {
    const cs = new Set(g.cargos.map(chave))
    return (dados?.cargos ?? []).filter((c) => cs.has(chave(c.cargo))).reduce((s, c) => s + c.total, 0)
  }
  const semGhe = (dados?.cargos ?? []).filter((c) => !(dados?.ghes ?? []).some((g) => g.ativo && g.cargos.some((x) => chave(x) === chave(c.cargo))))

  const salvar = async () => {
    if (!edit) return
    const faltas = agentes.map((a, i) => ({ i, f: faltasAgente(a) })).filter((x) => x.f.length)
    if (faltas.length) return setErro(faltas.map((x) => `Agente ${x.i + 1}: falta ${x.f.join(", ")}.`).join("\n"))
    setSalvando(true)
    setErro(null)
    try {
      const res = await fetch("/api/ghes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaId, ghe: { ...edit, agentes: agentes.map(deForm) } }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error?.message || "Erro ao salvar o GHE.")
      toast.success("GHE salvo.")
      setEdit(null)
      carregar()
    } catch (err: any) {
      setErro(err.message)
    } finally {
      setSalvando(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!excluir?.id) return
    const res = await fetch(`/api/ghes?empresaId=${empresaId}&id=${excluir.id}`, { method: "DELETE" })
    const body = await res.json()
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao excluir.")
    toast.success("GHE excluído.")
    setExcluir(null)
    carregar()
  }

  const upd = (i: number, p: Partial<AgenteForm>) => setAgentes(agentes.map((a, idx) => (idx === i ? { ...a, ...p } : a)))
  const ambiente = (id: string) => dados?.ambientes.find((a) => a.id === id)
  const semAgente = agentes.length === 1 && agentes[0].codAgNoc === AUSENCIA

  return (
    <div className="space-y-6">
      <DashboardHeader title="GHE" subtitle="Grupos homogêneos de exposição: cargos com a mesma condição de trabalho" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Monte um GHE por condição de trabalho e indique os cargos que fazem parte dele. No{" "}
          <Link href={`/empresa/${empresaId}/eventos`} className="text-brand-strong hover:underline">S-2240 em lote</Link>, cada trabalhador recebe o GHE do seu cargo.
        </p>
        <Button onClick={() => abrir(novoGhe())} disabled={!dados}>
          <Plus className="w-4 h-4 mr-1" /> Novo GHE
        </Button>
      </div>

      {dados && semGhe.length > 0 && dados.ghes.length > 0 && (
        <ModalNotice tone="warning">
          {semGhe.length} cargo(s) com trabalhadores ativos ainda sem GHE: {semGhe.slice(0, 6).map((c) => c.cargo).join(", ")}
          {semGhe.length > 6 ? "…" : ""}
        </ModalNotice>
      )}

      {!dados ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : !dados.ghes.length ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <Boxes className="w-10 h-10 mx-auto text-muted-foreground mb-3" strokeWidth={1.5} />
          <p className="font-medium">Nenhum GHE cadastrado</p>
          <p className="text-sm text-muted-foreground mt-1">
            {dados.cargos.length} cargo(s) com trabalhadores ativos. Comece pelo grupo mais comum, como os administrativos sem agente nocivo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {dados.ghes.map((g) => {
            const amb = ambiente(g.ambienteId)
            return (
              <section key={g.id} className="rounded-xl border border-border bg-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold truncate">
                      {g.nome} {!g.ativo && <span className="text-xs font-normal text-muted-foreground">(inativo)</span>}
                    </h3>
                    <p className="text-sm text-muted-foreground truncate">{amb ? amb.dsc_setor : "Ambiente removido"}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon-sm" variant="ghost" aria-label={`Editar ${g.nome}`} onClick={() => abrir(g)}><Pencil className="w-4 h-4" /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Excluir ${g.nome}`} onClick={() => setExcluir(g)}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                </div>
                <p className="text-sm">
                  {g.agentes.length === 1 && g.agentes[0].codAgNoc === AUSENCIA
                    ? "Sem agente nocivo"
                    : `Agentes: ${g.agentes.map((a) => a.codAgNoc).join(", ")}`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {g.cargos.length ? (
                    g.cargos.map((c) => (
                      <span key={c} className="text-xs rounded-full bg-muted px-2 py-0.5">{c}</span>
                    ))
                  ) : (
                    <span className="text-xs text-warning">Nenhum cargo vinculado</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> {trabalhadoresDe(g)} trabalhador(es) ativo(s)
                </p>
              </section>
            )
          })}
        </div>
      )}

      {/* ----------------------------- Editor ----------------------------- */}
      <Modal
        open={!!edit}
        onOpenChange={(o) => !o && !salvando && setEdit(null)}
        size="xl"
        icon={Boxes}
        tone="brand"
        title={edit?.id ? `Editar ${edit.nome}` : "Novo GHE"}
        description="Condição de trabalho comum aos cargos escolhidos. Os dados seguem as regras do S-2240."
        footer={
          <>
            <Button variant="outline" onClick={() => setEdit(null)} disabled={salvando}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando…" : "Salvar GHE"}</Button>
          </>
        }
      >
        {edit && dados && (
          <div className="space-y-6">
            {erro && <ModalNotice tone="danger"><span className="whitespace-pre-line">{erro}</span></ModalNotice>}

            {!edit.id && dados.modelos.length > 0 && (
              <div className="rounded-lg bg-muted/40 p-4 space-y-2">
                <p className="text-sm font-medium flex items-center gap-2"><Copy className="w-4 h-4" /> Começar de um S-2240 já registrado (opcional)</p>
                <Choice
                  value=""
                  onChange={copiarDe}
                  placeholder="Escolher S-2240 para copiar…"
                  options={dados.modelos.map(
                    (m) => [m.exposicaoId, `${m.setor} · ${m.agentes === AUSENCIA ? "sem agente nocivo" : m.agentes || "—"} · usado ${m.total}x`] as const
                  )}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field label="Nome do GHE *" className="md:col-span-2">
                <TextInput value={edit.nome} maxLength={80} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} placeholder="Ex.: GHE 01 - Administrativo" />
              </Field>
              <Field label="Situação">
                <Choice value={edit.ativo ? "1" : "0"} onChange={(v) => setEdit({ ...edit, ativo: v === "1" })} options={[["1", "Ativo"], ["0", "Inativo"]]} />
              </Field>
              <Field label="Ambiente de trabalho *" className="md:col-span-3">
                {dados.ambientes.length ? (
                  <Choice
                    value={edit.ambienteId}
                    onChange={(v) => setEdit({ ...edit, ambienteId: v })}
                    options={dados.ambientes
                      .filter((a) => a.ativo || a.id === edit.ambienteId)
                      .map((a) => [a.id, a.nome === a.dsc_setor ? a.nome : `${a.nome} · ${a.dsc_setor}`] as const)}
                  />
                ) : (
                  <p className="text-sm text-warning">
                    Nenhum ambiente cadastrado. <Link href={`/empresa/${empresaId}/ambientes`} className="underline">Cadastre em Ambientes e responsáveis</Link>.
                  </p>
                )}
              </Field>
              <Field label="Atividades desempenhadas *" className="md:col-span-3">
                <Textarea value={edit.dscAtivDes} maxLength={999} onChange={(e) => setEdit({ ...edit, dscAtivDes: e.target.value })} className="min-h-[72px]" />
                <Ajuda>Verbos no infinitivo. Vai igual para todos os trabalhadores do GHE.</Ajuda>
              </Field>
              <Field label="Descrição interna" className="md:col-span-3">
                <TextInput value={edit.descricao ?? ""} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} placeholder="Opcional. Não vai para o eSocial." />
              </Field>
            </div>

            <section className="space-y-2">
              <p className="text-sm font-medium">Cargos deste GHE</p>
              {dados.cargos.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-56 overflow-y-auto rounded-lg border border-border p-2">
                  {dados.cargos.map((c) => {
                    const outro = dono.get(chave(c.cargo))
                    const marcado = edit.cargos.some((x) => chave(x) === chave(c.cargo))
                    return (
                      <label key={c.cargo} className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm ${outro ? "opacity-60" : "cursor-pointer hover:bg-muted/60"}`}>
                        <Checkbox
                          checked={marcado}
                          disabled={!!outro && !marcado}
                          onCheckedChange={(v) =>
                            setEdit({ ...edit, cargos: v ? [...edit.cargos, c.cargo] : edit.cargos.filter((x) => chave(x) !== chave(c.cargo)) })
                          }
                        />
                        <span className="flex-1 min-w-0 truncate">{c.cargo}</span>
                        <span className="text-xs text-muted-foreground shrink-0">{outro ? outro : `${c.total}`}</span>
                      </label>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum trabalhador ativo com cargo informado.</p>
              )}
            </section>

            <section className="space-y-2">
              <p className="text-sm font-medium">Responsáveis técnicos *</p>
              {dados.responsaveis.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 rounded-lg border border-border p-2">
                  {dados.responsaveis
                    .filter((r) => r.ativo || edit.responsavelIds.includes(r.id))
                    .map((r) => (
                      <label key={r.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm cursor-pointer hover:bg-muted/60">
                        <Checkbox
                          checked={edit.responsavelIds.includes(r.id)}
                          onCheckedChange={(v) =>
                            setEdit({ ...edit, responsavelIds: v ? [...edit.responsavelIds, r.id] : edit.responsavelIds.filter((x) => x !== r.id) })
                          }
                        />
                        <span className="truncate">{/^Respons[aá]vel CPF/i.test(r.nome) ? `CPF ${r.cpf}` : r.nome}</span>
                        {r.nr_oc && <span className="text-xs text-muted-foreground shrink-0">{r.ide_oc === "1" ? "CRM" : r.ide_oc === "4" ? "CREA" : "Conselho"} {r.nr_oc}/{r.uf_oc}</span>}
                      </label>
                    ))}
                </div>
              ) : (
                <p className="text-sm text-warning">
                  Nenhum responsável cadastrado. <Link href={`/empresa/${empresaId}/ambientes`} className="underline">Cadastre em Ambientes e responsáveis</Link>.
                </p>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-sm font-medium">Agentes nocivos (Tabela 24)</p>
                <div className="flex gap-2">
                  {!semAgente && (
                    <Button size="sm" variant="outline" onClick={() => setAgentes([agenteVazio(AUSENCIA)])}>Sem agente nocivo</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setAgentes(semAgente ? [agenteVazio()] : [...agentes, agenteVazio()])}>
                    <Plus className="w-4 h-4 mr-1" /> Agente
                  </Button>
                </div>
              </div>

              {agentes.map((a, i) => {
                const aus = a.codAgNoc === AUSENCIA
                return (
                  <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">Agente {i + 1}</span>
                      {agentes.length > 1 && (
                        <Button size="icon-sm" variant="ghost" aria-label="Remover agente" onClick={() => setAgentes(agentes.filter((_, x) => x !== i))}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Field label="Agente *" className="md:col-span-2">
                        <TabelaInput
                          tabela="24"
                          value={a.codAgNoc}
                          onChange={(codigo, item) =>
                            upd(i, { codAgNoc: codigo, dscAgNoc: codigo === AUSENCIA ? "" : item && !a.dscAgNoc ? item.descricao.slice(0, 100) : a.dscAgNoc })
                          }
                          placeholder="Digite: ruído, calor, sílica, 09.01.001…"
                        />
                      </Field>
                      {!aus && a.codAgNoc && (
                        <Field label={EXIGE_DSC_AGENTE.includes(a.codAgNoc) ? "Descrição *" : "Descrição"}>
                          <TextInput value={a.dscAgNoc} maxLength={100} onChange={(e) => upd(i, { dscAgNoc: e.target.value })} />
                        </Field>
                      )}
                    </div>
                    {!aus && a.codAgNoc && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <Field label="Avaliação *">
                            <Choice value={a.tpAval} onChange={(v) => upd(i, { tpAval: v as "1" | "2" })} options={[["1", "Quantitativa"], ["2", "Qualitativa"]]} />
                          </Field>
                          {a.tpAval === "1" && (
                            <>
                              <Field label="Valor medido *">
                                <TextInput value={a.intConc} inputMode="decimal" onChange={(e) => upd(i, { intConc: e.target.value })} />
                              </Field>
                              <Field label="Unidade *">
                                <Choice value={a.unMed} onChange={(v) => upd(i, { unMed: v })} options={UNIDADES} />
                              </Field>
                              {EXIGE_LIM_TOL.includes(a.codAgNoc) && (
                                <Field label="Limite de tolerância *">
                                  <TextInput value={a.limTol} inputMode="decimal" onChange={(e) => upd(i, { limTol: e.target.value })} />
                                </Field>
                              )}
                              <Field label="Técnica de medição *" className="md:col-span-2">
                                <TextInput value={a.tecMedicao} maxLength={40} onChange={(e) => upd(i, { tecMedicao: e.target.value })} placeholder="Ex.: NHO 01" />
                              </Field>
                            </>
                          )}
                          {a.codAgNoc === "05.01.001" && (
                            <Field label="Nº do processo *">
                              <TextInput value={a.nrProcJud} onChange={(e) => upd(i, { nrProcJud: e.target.value })} />
                            </Field>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <Field label="EPC *">
                            <Choice
                              value={a.utilizEPC}
                              onChange={(v) => upd(i, { utilizEPC: v as AgenteForm["utilizEPC"], eficEpc: v === "2" ? a.eficEpc : "" })}
                              options={[["2", "Adota EPC"], ["1", "Não adota"], ["0", "Não se aplica"]]}
                            />
                          </Field>
                          {a.utilizEPC === "2" && (
                            <Field label="EPC eficaz? *">
                              <Choice value={a.eficEpc} onChange={(v) => upd(i, { eficEpc: v as SN })} options={SIM_NAO} />
                            </Field>
                          )}
                          <Field label="EPI *">
                            <Choice
                              value={a.utilizEPI}
                              onChange={(v) => upd(i, { utilizEPI: v as AgenteForm["utilizEPI"], eficEpi: v === "2" ? a.eficEpi : "" })}
                              options={[["2", "Usa EPI"], ["1", "Não usa"], ["0", "Não se aplica"]]}
                            />
                          </Field>
                          {a.utilizEPI === "2" && (
                            <Field label="EPI eficaz? *">
                              <Choice value={a.eficEpi} onChange={(v) => upd(i, { eficEpi: v as SN })} options={SIM_NAO} />
                            </Field>
                          )}
                        </div>
                        {a.utilizEPI === "2" && (
                          <div className="space-y-3 rounded-lg border border-border bg-card p-3">
                            <Field label="CA dos EPIs *">
                              <TextInput value={a.epis} onChange={(e) => upd(i, { epis: e.target.value })} placeholder="Ex.: 12345, 67890" />
                            </Field>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2">
                              {REQUISITOS_EPI.map(([k, label]) => (
                                <Field key={k} label={label}>
                                  <Choice value={a.epiCompl[k]} onChange={(v) => upd(i, { epiCompl: { ...a.epiCompl, [k]: v as SN } })} options={SIM_NAO} />
                                </Field>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                    {aus && <Ajuda>Sem agente nocivo não há mais nada a informar sobre riscos e proteção.</Ajuda>}
                  </div>
                )
              })}
            </section>
          </div>
        )}
      </Modal>

      <Modal
        open={!!excluir}
        onOpenChange={(o) => !o && setExcluir(null)}
        size="sm"
        icon={Trash2}
        tone="danger"
        title={`Excluir ${excluir?.nome ?? "GHE"}?`}
        description="Os S-2240 já gerados com este GHE não mudam. Os cargos dele ficam sem GHE."
        footer={
          <>
            <Button variant="outline" onClick={() => setExcluir(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmarExclusao}>Excluir</Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">Se quiser só parar de usar, edite e marque como inativo.</p>
      </Modal>
    </div>
  )
}
