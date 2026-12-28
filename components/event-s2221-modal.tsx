"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { MODAL_RESPONSIVO } from "@/components/ui/modal"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FlaskConical } from "lucide-react"
import { db } from "@/lib/data-client"
import { createSstEvent } from "@/lib/esocial/transmission/gateway"
import { MESES_VALIDADE_TOXICOLOGICO } from "@/lib/esocial/events/S-2221"
import { Ajuda, Choice, ErrorList, Field, RascunhosSalvos, RodapeFormulario, Section, TextInput, TrabalhadorSection, UFS, useRascunhos, useTrabalhador } from "./esocial-form-parts"
import { toast } from "sonner"
import { MedicoPicker } from "./medico-picker"

interface Props {
  isOpen: boolean
  onClose: () => void
  onCreated?: () => void
}

const vazio = (v: string) => (v.trim() ? v.trim() : null)
const formatarCnpj = (v: string) => {
  const c = v.replace(/[^0-9A-Za-z]/g, "").toUpperCase().slice(0, 14)
  return c.replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\d{0,2}).*/, (_, a, b, d, e, f) => `${a}.${b}.${d}/${e}${f ? `-${f}` : ""}`)
}

export default function EventS2221Modal({ isOpen, onClose, onCreated }: Props) {
  const t = useTrabalhador(isOpen)
  const [dtExame, setDtExame] = useState("")
  const [cnpjLab, setCnpjLab] = useState("")
  const [codSeqExame, setCodSeqExame] = useState("")
  const [medico, setMedico] = useState({ nmMed: "", nrCRM: "", ufCRM: "" })
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  // Sugere laboratório e médico a partir do último exame toxicológico da empresa
  useEffect(() => {
    if (!t.empresaId) return
    db.from("toxicologicos")
      .select("dados")
      .eq("empresa_id", t.empresaId)
      .order("dt_exame", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const d = data?.[0]?.dados
        if (!d) return
        setCnpjLab((c) => c || formatarCnpj(d.cnpjLab ?? ""))
        setMedico((m) => (m.nmMed ? m : { nmMed: d.nmMed ?? "", nrCRM: d.nrCRM ?? "", ufCRM: d.ufCRM ?? "" }))
      })
  }, [t.empresaId])

  const rascunhos = useRascunhos(
    "S-2221",
    isOpen,
    { trabalhador: t.estado, dtExame, cnpjLab, codSeqExame, medico },
    {
      vazio: !t.funcionarioId && !dtExame && !codSeqExame,
      resumo: t.funcionario ? `${t.funcionario.nome}${t.matricula ? ` · matrícula ${t.matricula}` : ""}` : "",
    }
  )

  const reset = () => {
    t.reset()
    setDtExame("")
    setCodSeqExame("")
    setErrors([])
  }

  const continuarRascunho = (r: Parameters<typeof rascunhos.abrir>[0]) => {
    const d = rascunhos.abrir(r)
    setDtExame(d.dtExame)
    setCnpjLab(d.cnpjLab)
    setCodSeqExame(d.codSeqExame)
    setMedico(d.medico)
    setErrors([])
    t.restaurar(d.trabalhador)
  }

  const handleClose = () => {
    if (saving) return
    if (rascunhos.salvarAgora()) toast.message("Rascunho guardado. Você pode continuar depois.")
    reset()
    onClose()
  }

  const salvarRascunho = () => {
    if (!rascunhos.salvarAgora()) {
      toast.error("Escolha o trabalhador ou preencha algum campo antes de salvar o rascunho.")
      return
    }
    toast.success("Rascunho salvo. Ele aparece no topo deste formulário quando você voltar.")
    reset()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!t.empresaId || !t.funcionarioId) {
      setErrors(["Escolha o trabalhador."])
      return
    }
    const dados = {
      dtExame,
      cnpjLab: cnpjLab.replace(/[^0-9A-Za-z]/g, "").toUpperCase(),
      codSeqExame: codSeqExame.trim().toUpperCase(),
      nmMed: medico.nmMed.trim(),
      nrCRM: vazio(medico.nrCRM),
      ufCRM: medico.ufCRM || null,
    }
    try {
      setSaving(true)
      setErrors([])
      await createSstEvent("S-2221", { empresaId: t.empresaId, funcionarioId: t.funcionarioId, matricula: t.matricula || null, dados })
      rascunhos.concluir()
      toast.success("Evento S-2221 gerado. Ele está na lista de eventos, pronto para enviar.")
      reset()
      onCreated?.()
      onClose()
    } catch (err: any) {
      setErrors(err.errors?.length ? err.errors : [err.message || "Erro ao gerar o evento."])
      document.getElementById("s2221-erros")?.scrollIntoView({ behavior: "smooth" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className={`bg-background w-[calc(100vw-2rem)] max-w-3xl sm:max-w-3xl max-h-[90dvh] overflow-y-auto overflow-x-hidden ${MODAL_RESPONSIVO}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <FlaskConical className="w-5 h-5 text-primary" />
            S-2221 · Exame toxicológico do motorista profissional
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Obrigatório para motoristas profissionais empregados (CLT). O evento é validado ao gerar e enviado depois, pela lista de eventos.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <RascunhosSalvos rascunhos={rascunhos.outros} onContinuar={continuarRascunho} onDescartar={rascunhos.descartar} />
          <div id="s2221-erros">
            <ErrorList errors={errors} />
          </div>

          <TrabalhadorSection t={t} />

          <Section
            title="Exame toxicológico"
            description={`Dados do laudo emitido pelo laboratório. O exame vale por ${MESES_VALIDADE_TOXICOLOGICO} meses; o sistema avisa quando o próximo estiver perto de vencer.`}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field label="Data da coleta *">
                <TextInput type="date" value={dtExame} onChange={(e) => setDtExame(e.target.value)} max={new Date().toISOString().slice(0, 10)} required />
              </Field>
              <Field label="CNPJ do laboratório *">
                <TextInput value={cnpjLab} onChange={(e) => setCnpjLab(formatarCnpj(e.target.value))} placeholder="00.000.000/0000-00" required />
              </Field>
              <Field label="Código do exame *">
                <TextInput
                  value={codSeqExame}
                  onChange={(e) => setCodSeqExame(e.target.value.replace(/[^0-9A-Za-z]/g, "").toUpperCase().slice(0, 11))}
                  placeholder="AB123456789"
                  className="font-mono"
                  required
                />
              </Field>
            </div>
            <Ajuda>O código do exame tem 2 letras e 9 números e vem impresso no laudo do laboratório.</Ajuda>
          </Section>

          <Section title="Médico revisor" description="Médico que assinou o laudo. Sugerido a partir do último exame desta empresa.">
            <MedicoPicker empresaId={t.empresaId} onPick={(m) => setMedico({ nmMed: m.nome, nrCRM: m.crm, ufCRM: m.uf_crm })} />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Field label="Nome *" className="md:col-span-2">
                <TextInput value={medico.nmMed} onChange={(e) => setMedico({ ...medico, nmMed: e.target.value })} maxLength={70} />
              </Field>
              <Field label="CRM *">
                <TextInput value={medico.nrCRM} onChange={(e) => setMedico({ ...medico, nrCRM: e.target.value })} maxLength={10} />
              </Field>
              <Field label="UF do CRM *">
                <Choice value={medico.ufCRM} onChange={(v) => setMedico({ ...medico, ufCRM: v })} options={UFS.map((u) => [u, u] as const)} />
              </Field>
            </div>
          </Section>

          <RodapeFormulario salvoEm={rascunhos.salvoEm} saving={saving} rotuloGerar="Gerar S-2221" onFechar={handleClose} onSalvarRascunho={salvarRascunho} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
