"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { notFound, useParams } from "next/navigation"
import { ArrowDown, ArrowLeft, ArrowUp, FilePlus2, Printer, Plus, Save, Stamp, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Modal, ModalNotice } from "@/components/ui/modal"
import { Ajuda, Field, TextInput } from "@/components/esocial-form-parts"
import { NOMES_BLOCO, tipoDocumento, type Secao } from "@/lib/documentos/catalogo"
import { cn } from "@/lib/utils"

interface Documento {
  id: string
  tipo: string
  titulo: string
  versao: number
  status: "rascunho" | "emitido"
  data_emissao: string | null
  validade: string | null
  responsavel_nome: string | null
  responsavel_registro: string | null
  secoes: Secao[]
  updated_at: string
}

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")

export default function DocumentoTipoPage() {
  const { empresaId, tipo } = useParams<{ empresaId: string; tipo: string }>()
  const t = tipoDocumento(tipo)
  if (!t || t.link) notFound()

  const [versoes, setVersoes] = useState<Documento[] | null>(null)
  const [edit, setEdit] = useState<Documento | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmarEmissao, setConfirmarEmissao] = useState(false)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)

  const carregar = useCallback(async () => {
    const res = await fetch(`/api/documentos?empresaId=${empresaId}&tipo=${tipo}`)
    const body = await res.json()
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao carregar.")
    setVersoes(body)
    const rascunho = (body as Documento[]).find((d) => d.status === "rascunho")
    setEdit(rascunho ? { ...rascunho } : null)
  }, [empresaId, tipo])

  useEffect(() => {
    carregar()
  }, [carregar])

  const criar = async () => {
    const res = await fetch("/api/documentos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ empresaId, tipo }),
    })
    const body = await res.json()
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao criar.")
    toast.success(body.versao > 1 ? `Versão ${body.versao} criada a partir da anterior.` : "Documento criado com o modelo inicial.")
    carregar()
  }

  const salvar = async (emitir = false) => {
    if (!edit) return
    setSalvando(true)
    setErro(null)
    try {
      const res = await fetch(`/api/documentos/${edit.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...edit, emitir }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error?.message || "Erro ao salvar.")
      toast.success(emitir ? `Versão ${body.versao} emitida.` : "Rascunho salvo.")
      setConfirmarEmissao(false)
      carregar()
    } catch (err: any) {
      setErro(err.message)
      setConfirmarEmissao(false)
    } finally {
      setSalvando(false)
    }
  }

  const excluir = async () => {
    if (!edit) return
    const res = await fetch(`/api/documentos/${edit.id}`, { method: "DELETE" })
    const body = await res.json()
    setConfirmarExclusao(false)
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao excluir.")
    toast.success("Rascunho excluído.")
    carregar()
  }

  const secao = (i: number, p: Partial<Secao>) => edit && setEdit({ ...edit, secoes: edit.secoes.map((x, idx) => (idx === i ? { ...x, ...p } : x)) })
  const mover = (i: number, d: -1 | 1) => {
    if (!edit) return
    const s = [...edit.secoes]
    ;[s[i], s[i + d]] = [s[i + d], s[i]]
    setEdit({ ...edit, secoes: s })
  }

  const emitidas = (versoes ?? []).filter((v) => v.status === "emitido")

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href={`/empresa/${empresaId}/documentos`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Documentos
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t.sigla}</h1>
          <p className="text-sm text-muted-foreground">
            {t.nome}
            {t.norma ? ` · ${t.norma}` : ""}
            {t.validadeMeses ? ` · validade sugerida de ${t.validadeMeses} meses` : ""}
          </p>
        </div>
        {!!versoes?.length && !edit && (
          <Button onClick={criar}>
            <FilePlus2 className="w-4 h-4 mr-1" /> {versoes.length ? "Nova versão" : "Criar documento"}
          </Button>
        )}
      </div>

      {t.blocos.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Montado automaticamente com os cadastros da empresa: {t.blocos.map((b) => NOMES_BLOCO[b].charAt(0).toLowerCase() + NOMES_BLOCO[b].slice(1)).join(", ")}.{" "}
          {t.blocos.includes("ghes") && (
            <Link href={`/empresa/${empresaId}/ghe`} className="text-brand-strong hover:underline">Ver GHEs</Link>
          )}
        </p>
      )}

      {!versoes ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : !versoes.length ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">Nenhum {t.sigla} criado</p>
          <p className="mt-1 text-sm text-muted-foreground">O documento começa com um modelo de seções que você ajusta antes de emitir.</p>
          <Button className="mt-4" onClick={criar}>
            <FilePlus2 className="w-4 h-4 mr-1" /> Criar documento
          </Button>
        </div>
      ) : (
        <>
          {edit && (
            <section className="rounded-xl border border-border bg-card p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">
                  Rascunho · versão {edit.versao}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setConfirmarExclusao(true)} disabled={salvando}>
                    <Trash2 className="w-4 h-4 mr-1" /> Excluir rascunho
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/empresa/${empresaId}/documentos/${tipo}/${edit.id}`} target="_blank">
                      <Printer className="w-4 h-4 mr-1" /> Pré-visualizar
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => salvar(false)} disabled={salvando}>
                    <Save className="w-4 h-4 mr-1" /> Salvar
                  </Button>
                  <Button size="sm" onClick={() => setConfirmarEmissao(true)} disabled={salvando}>
                    <Stamp className="w-4 h-4 mr-1" /> Emitir
                  </Button>
                </div>
              </div>

              {erro && <ModalNotice tone="danger"><span className="whitespace-pre-line">{erro}</span></ModalNotice>}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Field label="Título *" className="md:col-span-4">
                  <TextInput value={edit.titulo} onChange={(e) => setEdit({ ...edit, titulo: e.target.value })} />
                </Field>
                <Field label="Responsável técnico" className="md:col-span-2">
                  <TextInput value={edit.responsavel_nome ?? ""} onChange={(e) => setEdit({ ...edit, responsavel_nome: e.target.value })} />
                </Field>
                <Field label="Registro profissional" className="md:col-span-2">
                  <TextInput value={edit.responsavel_registro ?? ""} placeholder="Ex.: CREA 12345/SE" onChange={(e) => setEdit({ ...edit, responsavel_registro: e.target.value })} />
                </Field>
                <Field label="Data de emissão">
                  <Input type="date" value={edit.data_emissao ?? ""} onChange={(e) => setEdit({ ...edit, data_emissao: e.target.value || null })} />
                </Field>
                <Field label="Válido até">
                  <Input type="date" value={edit.validade ?? ""} onChange={(e) => setEdit({ ...edit, validade: e.target.value || null })} />
                </Field>
                <div className="md:col-span-2 flex items-end">
                  <Ajuda>Em branco, ao emitir: emissão hoje{t.validadeMeses ? ` e validade de ${t.validadeMeses} meses` : ""}.</Ajuda>
                </div>
              </div>

              <div className="space-y-4">
                {edit.secoes.map((s, i) => (
                  <div key={i} className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs tabular-nums text-muted-foreground w-5">{i + 1}.</span>
                      <TextInput value={s.titulo} onChange={(e) => secao(i, { titulo: e.target.value })} aria-label={`Título da seção ${i + 1}`} />
                      <Button variant="ghost" size="icon-sm" aria-label="Subir seção" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Descer seção" disabled={i === edit.secoes.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Remover seção" onClick={() => setEdit({ ...edit, secoes: edit.secoes.filter((_, x) => x !== i) })}><Trash2 className="w-4 h-4" /></Button>
                    </div>
                    <Textarea
                      value={s.texto}
                      onChange={(e) => secao(i, { texto: e.target.value })}
                      className={cn("min-h-[110px]", !s.texto.trim() && "border-warning/50")}
                      placeholder="Escreva o conteúdo desta seção…"
                      aria-label={`Texto da seção ${s.titulo}`}
                    />
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setEdit({ ...edit, secoes: [...edit.secoes, { titulo: "Nova seção", texto: "" }] })}>
                  <Plus className="w-4 h-4 mr-1" /> Seção
                </Button>
              </div>
            </section>
          )}

          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <h2 className="px-5 py-3 font-semibold border-b border-border">Versões emitidas</h2>
            {emitidas.length ? (
              <table className="w-full text-sm">
                <thead className="bg-muted text-left text-xs text-muted-foreground">
                  <tr><th className="px-5 py-2">Versão</th><th className="px-3 py-2">Emissão</th><th className="px-3 py-2">Validade</th><th className="px-3 py-2">Responsável</th><th className="px-5 py-2" /></tr>
                </thead>
                <tbody>
                  {emitidas.map((v) => (
                    <tr key={v.id} className="border-t border-border">
                      <td className="px-5 py-2.5 tabular-nums">{v.versao}</td>
                      <td className="px-3 py-2.5 tabular-nums">{dataBR(v.data_emissao)}</td>
                      <td className="px-3 py-2.5 tabular-nums">{dataBR(v.validade)}</td>
                      <td className="px-3 py-2.5">{v.responsavel_nome ?? "—"}</td>
                      <td className="px-5 py-2.5 text-right">
                        <Link href={`/empresa/${empresaId}/documentos/${tipo}/${v.id}`} target="_blank" className="inline-flex items-center gap-1 text-brand-strong hover:underline">
                          <Printer className="w-4 h-4" /> Abrir / imprimir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-5 py-4 text-sm text-muted-foreground">Nenhuma versão emitida ainda.</p>
            )}
          </section>
        </>
      )}

      <Modal
        open={confirmarEmissao}
        onOpenChange={(o) => !o && setConfirmarEmissao(false)}
        size="sm"
        icon={Stamp}
        tone="brand"
        title={`Emitir a versão ${edit?.versao ?? ""}?`}
        description="Depois de emitida, a versão não pode mais ser alterada. Para mudar algo, crie uma nova versão."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmarEmissao(false)}>Cancelar</Button>
            <Button onClick={() => salvar(true)} disabled={salvando}>{salvando ? "Emitindo…" : "Emitir"}</Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">Os quadros automáticos (GHEs, riscos, médicos…) ficam guardados como estão hoje nos cadastros.</p>
      </Modal>

      <Modal
        open={confirmarExclusao}
        onOpenChange={(o) => !o && setConfirmarExclusao(false)}
        size="sm"
        icon={Trash2}
        tone="danger"
        title="Excluir o rascunho?"
        description="O texto deste rascunho será apagado. As versões emitidas não mudam."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmarExclusao(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={excluir}>Excluir</Button>
          </>
        }
      >
        <span />
      </Modal>
    </div>
  )
}
