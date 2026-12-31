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
import { Ajuda, Choice, Field, TextInput } from "@/components/esocial-form-parts"
import { agenteVazio, deForm, EditorAgentes, paraForm, type Agente, type AgenteForm } from "@/components/ghe-agentes"
import { faltasAgente } from "@/lib/esocial/events/S-2240/agente"

/**
 * GHE: grupos de cargos com a mesma condição de trabalho (ambiente, atividades, agentes e
 * proteção). No S-2240 em lote, cada trabalhador recebe o GHE do seu cargo.
 */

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

interface Dados {
  ghes: Ghe[]
  cargos: { cargo: string; total: number }[]
  modelos: { exposicaoId: string; setor: string; atividade: string; agentes: string; total: number }[]
  ambientes: { id: string; nome: string; dsc_setor: string; ativo: boolean }[]
  responsaveis: { id: string; nome: string; cpf: string; ide_oc: string | null; nr_oc: string | null; uf_oc: string | null; ativo: boolean }[]
}

const AUSENCIA = "09.01.001"
const chave = (c: string) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase()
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
    const faltas = agentes.map((a, i) => ({ i, f: faltasAgente(deForm(a)) })).filter((x) => x.f.length)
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

  const ambiente = (id: string) => dados?.ambientes.find((a) => a.id === id)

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

            <EditorAgentes agentes={agentes} onChange={setAgentes} />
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
