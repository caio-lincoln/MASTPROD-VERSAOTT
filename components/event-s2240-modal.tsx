"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { MODAL_RESPONSIVO } from "@/components/ui/modal"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Plus, Trash2, Wind, AlertTriangle, CheckCircle2, Pencil } from "lucide-react"
import { toast } from "sonner"
import { db } from "@/lib/data-client"
import { createS2240Event } from "@/lib/esocial/transmission/gateway"
import { EXIGE_DSC_AGENTE, EXIGE_LIM_TOL } from "@/lib/esocial/events/S-2240/validator"
import {
  Ajuda,
  Choice,
  ErrorList,
  Field,
  RascunhosSalvos,
  RodapeFormulario,
  Section,
  SIM_NAO,
  TabelaInput,
  TextInput,
  TrabalhadorSection,
  UFS,
  useRascunhos,
  useTrabalhador,
  type EstadoTrabalhador,
} from "./esocial-form-parts"
import { cn } from "@/lib/utils"

interface EventS2240ModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated?: () => void
  /** Retificação: id do S-2240 aceito que será substituído (o formulário abre preenchido) */
  retificarEventoId?: string | null
}

const NOVO = "__novo__"
const AUSENCIA = "09.01.001"

export const UNIDADES = [
  ["1", "dose diária de ruído"], ["2", "dB (linear)"], ["3", "dB(C)"], ["4", "dB(A)"], ["5", "m/s²"],
  ["6", "m/s^1,75"], ["7", "ppm"], ["8", "mg/m³"], ["9", "f/cm³"], ["10", "ºC"], ["11", "m/s"],
  ["12", "porcentual"], ["13", "lux"], ["14", "ufc/m³"], ["15", "dose diária"], ["16", "dose mensal"],
  ["17", "dose trimestral"], ["18", "dose anual"], ["19", "W/m²"], ["20", "A/m"], ["21", "mT"], ["22", "μT"],
  ["23", "mA"], ["24", "kV/m"], ["25", "V/m"], ["26", "J/m²"], ["27", "mJ/cm²"], ["28", "mSv"],
  ["29", "mppdc"], ["30", "UR (%)"],
] as const

export const REQUISITOS_EPI = [
  ["medProtecao", "Antes do EPI, foram priorizadas proteções coletivas ou administrativas?"],
  ["condFuncto", "As condições de funcionamento do EPI foram observadas?"],
  ["usoInint", "O EPI é usado durante toda a exposição?"],
  ["przValid", "O prazo de validade do CA é respeitado?"],
  ["periodicTroca", "A periodicidade de troca é respeitada?"],
  ["higienizacao", "A higienização do EPI é feita?"],
] as const

const ORGAOS = [["4", "CREA"], ["1", "CRM"], ["9", "Outro"]] as const

type SN = "S" | "N"

interface AgenteForm {
  codAgNoc: string
  dscAgNoc: string
  tpAval: "" | "1" | "2"
  intConc: string
  limTol: string
  unMed: string
  tecMedicao: string
  nrProcJud: string
  utilizEPC: "0" | "1" | "2"
  eficEpc: "" | SN
  utilizEPI: "0" | "1" | "2"
  eficEpi: "" | SN
  epis: string
  epiCompl: Record<(typeof REQUISITOS_EPI)[number][0], SN>
}

interface ResponsavelForm {
  nome: string
  ideOC: string
  dscOC: string
  nrOC: string
  ufOC: string
}

interface ResponsavelRow {
  id: string
  nome: string
  cpf: string
  ide_oc: string | null
  dsc_oc: string | null
  nr_oc: string | null
  uf_oc: string | null
}

const novoAgente = (): AgenteForm => ({
  codAgNoc: "",
  dscAgNoc: "",
  tpAval: "",
  intConc: "",
  limTol: "",
  unMed: "",
  tecMedicao: "",
  nrProcJud: "",
  utilizEPC: "0",
  eficEpc: "",
  utilizEPI: "0",
  eficEpi: "",
  epis: "",
  epiCompl: { medProtecao: "S", condFuncto: "S", usoInint: "S", przValid: "S", periodicTroca: "S", higienizacao: "S" },
})

const NOVO_RESP_VAZIO = { ativo: false, nome: "", cpf: "", ideOC: "4", dscOC: "", nrOC: "", ufOC: "" }

const toNumber = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")))
const fmtCpf = (c: string) => {
  const d = String(c || "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : c
}
const dataBR = (d: string) => d.split("-").reverse().join("/")

/** Nome importado do eSocial sem o nome real ("Responsável CPF …") */
const nomeProvisorio = (nome: string) => /^Respons[aá]vel CPF/i.test(nome || "")

function respForm(r: ResponsavelRow): ResponsavelForm {
  return {
    nome: nomeProvisorio(r.nome) ? "" : r.nome,
    ideOC: r.ide_oc || "",
    dscOC: r.dsc_oc || "",
    nrOC: r.nr_oc || "",
    ufOC: r.uf_oc || "",
  }
}

function faltando(f: ResponsavelForm): string[] {
  const falta: string[] = []
  if (!f.nome.trim()) falta.push("nome")
  if (!f.ideOC) falta.push("órgão de classe")
  if (f.ideOC === "9" && !f.dscOC.trim()) falta.push("sigla do órgão")
  if (!f.nrOC.trim()) falta.push("nº de inscrição")
  if (!f.ufOC) falta.push("UF")
  return falta
}

const rotuloOrgao = (f: ResponsavelForm) => (f.ideOC === "1" ? "CRM" : f.ideOC === "4" ? "CREA" : f.dscOC || "Órgão")

interface DadosRascunho {
  trabalhador: EstadoTrabalhador
  dtIni: string
  dtFim: string
  ambienteId: string
  novoAmb: { localAmb: string; dscSetor: string; tpInsc: string; nrInsc: string }
  dscAtivDes: string
  agentes: AgenteForm[]
  respSelecionados: string[]
  respEdicoes: Record<string, ResponsavelForm>
  novoResp: typeof NOVO_RESP_VAZIO
  obs: string
}

export default function EventS2240Modal({ isOpen, onClose, onCreated, retificarEventoId }: EventS2240ModalProps) {
  const retificando = !!retificarEventoId
  const [reciboOriginal, setReciboOriginal] = useState<string | null>(null)
  const t = useTrabalhador(isOpen)
  const [ambientes, setAmbientes] = useState<any[]>([])
  const [responsaveis, setResponsaveis] = useState<ResponsavelRow[]>([])
  const [episEmpresa, setEpisEmpresa] = useState<any[]>([])
  const [anterior, setAnterior] = useState<{ dtIni: string; status: string } | null>(null)
  // Início das condições já registradas no eSocial pela empresa: antes disso a obrigação de SST não existia
  const [dataMinima, setDataMinima] = useState<string | null>(null)

  const [dtIni, setDtIni] = useState("")
  const [dtFim, setDtFim] = useState("")
  const [ambienteId, setAmbienteId] = useState("")
  const [novoAmb, setNovoAmb] = useState({ localAmb: "1", dscSetor: "", tpInsc: "1", nrInsc: "" })
  const [dscAtivDes, setDscAtivDes] = useState("")
  const [agentes, setAgentes] = useState<AgenteForm[]>([novoAgente()])
  const [respSelecionados, setRespSelecionados] = useState<string[]>([])
  const [respEdicoes, setRespEdicoes] = useState<Record<string, ResponsavelForm>>({})
  const [editando, setEditando] = useState<string | null>(null)
  const [novoResp, setNovoResp] = useState(NOVO_RESP_VAZIO)
  const [obs, setObs] = useState("")

  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  // Rascunho em restauração: aplicado quando as listas da empresa terminam de carregar
  const restaurando = useRef<DadosRascunho | null>(null)

  useEffect(() => {
    const r = restaurando.current
    restaurando.current = null
    setAmbientes([])
    setResponsaveis([])
    if (!t.empresaId) return
    setNovoAmb((a) => ({ ...a, nrInsc: String(t.empresa?.cnpj || "").replace(/\D/g, "") }))
    db.from("ambientes_trabalho").select("*").eq("empresa_id", t.empresaId).eq("ativo", true).order("nome")
      .then(({ data }) => {
        setAmbientes(data || [])
        setAmbienteId(r ? r.ambienteId : data?.length ? data[0].id : NOVO)
      })
    db.from("responsaveis_registros_ambientais").select("*").eq("empresa_id", t.empresaId).eq("ativo", true).order("nome")
      .then(({ data }) => {
        const lista = (data || []) as ResponsavelRow[]
        setResponsaveis(lista)
        if (r) {
          setRespSelecionados(r.respSelecionados)
          setRespEdicoes(r.respEdicoes)
          setNovoResp(r.novoResp)
        } else {
          setRespEdicoes(Object.fromEntries(lista.map((x) => [x.id, respForm(x)])))
          // Com um único responsável cadastrado, ele já vem marcado
          setRespSelecionados(lista.length === 1 ? [lista[0].id] : [])
          setNovoResp({ ...NOVO_RESP_VAZIO, ativo: !lista.length })
        }
      })
    setDataMinima(null)
    db.from("exposicoes_trabalhador").select("dt_ini_condicao").eq("empresa_id", t.empresaId).eq("origem", "esocial").order("dt_ini_condicao").limit(1)
      .then(({ data }) => setDataMinima(data?.[0]?.dt_ini_condicao?.slice(0, 10) ?? null))
    db.from("epis").select("id, nome, certificado_aprovacao").eq("empresa_id", t.empresaId).eq("status", "ativo")
      .then(({ data }) => setEpisEmpresa((data || []).filter((e: any) => e.certificado_aprovacao)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.empresaId])

  const admissao = t.vinculo?.data_admissao?.slice(0, 10) ?? null
  // Sugestão para o primeiro S-2240 do vínculo: a admissão, mas nunca antes do início da obrigação
  const dtSugerida = admissao ? (dataMinima && admissao < dataMinima ? dataMinima : admissao) : null

  // S-2240 anterior do mesmo vínculo: o novo evento registra uma mudança de condição
  useEffect(() => {
    setAnterior(null)
    if (retificando || !t.funcionarioId || !t.matricula) return
    db.from("esocial_eventos")
      .select("status, xml_envio, created_at")
      .eq("funcionario_id", t.funcionarioId)
      .eq("tipo_evento", "S-2240")
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        const ev = (data || []).find((e: any) => String(e.xml_envio || "").includes(`<matricula>${t.matricula}</matricula>`))
        const ini = ev && String(ev.xml_envio).match(/<dtIniCondicao>([^<]+)</)?.[1]
        if (ev && ini) setAnterior({ dtIni: ini, status: ev.status })
        // Sem S-2240 anterior, já sugere a data de início (não sobrescreve o que foi digitado)
        else if (dtSugerida) setDtIni((d) => d || dtSugerida)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.funcionarioId, t.matricula, dtSugerida, retificando])

  const somenteAusencia = agentes.length === 1 && agentes[0].codAgNoc === AUSENCIA

  const updateAgente = (i: number, patch: Partial<AgenteForm>) =>
    setAgentes((list) => list.map((a, idx) => (idx === i ? { ...a, ...patch } : a)))

  const dados: DadosRascunho = {
    trabalhador: t.estado,
    dtIni,
    dtFim,
    ambienteId,
    novoAmb,
    dscAtivDes,
    agentes,
    respSelecionados,
    respEdicoes,
    novoResp,
    obs,
  }
  const rascunhos = useRascunhos("S-2240", isOpen, dados, {
    // Retificação não vira rascunho: os dados vêm do evento original
    vazio: retificando || (!t.funcionarioId && !dscAtivDes.trim() && !agentes.some((a) => a.codAgNoc)),
    resumo: t.funcionario ? `${t.funcionario.nome}${t.matricula ? ` · matrícula ${t.matricula}` : ""}` : "",
  })

  const limpar = () => {
    t.reset()
    setDtIni("")
    setDtFim("")
    setDscAtivDes("")
    setAgentes([novoAgente()])
    setObs("")
    setErrors([])
    setEditando(null)
    setNovoResp(NOVO_RESP_VAZIO)
  }

  const continuarRascunho = (r: { dados: DadosRascunho } & Parameters<typeof rascunhos.abrir>[0]) => {
    aplicar(rascunhos.abrir(r))
  }

  const aplicar = (d: DadosRascunho) => {
    setDtIni(d.dtIni)
    setDtFim(d.dtFim)
    setNovoAmb(d.novoAmb)
    setDscAtivDes(d.dscAtivDes)
    setAgentes(d.agentes?.length ? d.agentes : [novoAgente()])
    setObs(d.obs)
    setErrors([])
    if (d.trabalhador.empresaId === t.empresaId) {
      // Mesma empresa: as listas já estão carregadas
      setAmbienteId(d.ambienteId)
      setRespSelecionados(d.respSelecionados)
      setRespEdicoes(d.respEdicoes)
      setNovoResp(d.novoResp)
    } else {
      restaurando.current = d
    }
    t.restaurar(d.trabalhador)
  }

  // Retificação: abre com os dados do S-2240 aceito
  useEffect(() => {
    setReciboOriginal(null)
    if (!isOpen || !retificarEventoId) return
    fetch(`/api/esocial/events/${retificarEventoId}/dados`)
      .then(async (r) => {
        const b = await r.json()
        if (!r.ok) throw new Error(b?.error?.message || "Não foi possível carregar o evento original.")
        return b
      })
      .then((b) => {
        setReciboOriginal(b.recibo)
        const s = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(".", ","))
        aplicar({
          trabalhador: { empresaId: b.empresaId, funcionarioId: b.funcionarioId, matricula: b.matricula ?? "" },
          dtIni: b.dtIniCondicao ?? "",
          dtFim: b.dtFimCondicao ?? "",
          ambienteId: b.ambienteId,
          novoAmb: { localAmb: "1", dscSetor: "", tpInsc: "1", nrInsc: "" },
          dscAtivDes: b.dscAtivDes ?? "",
          agentes: (b.agentes ?? []).map((a: any) => ({
            ...novoAgente(),
            codAgNoc: a.codAgNoc ?? "",
            dscAgNoc: a.dscAgNoc ?? "",
            tpAval: a.tpAval ?? "",
            intConc: s(a.intConc),
            limTol: s(a.limTol),
            unMed: a.unMed ? String(a.unMed) : "",
            tecMedicao: a.tecMedicao ?? "",
            nrProcJud: a.nrProcJud ?? "",
            utilizEPC: a.utilizEPC ?? "0",
            eficEpc: a.eficEpc ?? "",
            utilizEPI: a.utilizEPI ?? "0",
            eficEpi: a.eficEpi ?? "",
            epis: (a.epis ?? []).join(", "),
            epiCompl: a.epiCompl ?? novoAgente().epiCompl,
          })),
          respSelecionados: b.responsavelIds ?? [],
          respEdicoes: {},
          novoResp: NOVO_RESP_VAZIO,
          obs: b.obsCompl ?? "",
        })
      })
      .catch((err) => setErrors([err.message]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, retificarEventoId])

  const fechar = () => {
    if (saving) return
    if (rascunhos.salvarAgora()) toast.message("Rascunho guardado. Você pode continuar depois.")
    limpar()
    onClose()
  }

  const salvarRascunho = () => {
    if (!rascunhos.salvarAgora()) {
      toast.error("Escolha o trabalhador ou preencha algum campo antes de salvar o rascunho.")
      return
    }
    toast.success("Rascunho salvo. Ele aparece no topo deste formulário quando você voltar.")
    limpar()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors([])
    if (!t.empresaId || !t.funcionarioId) {
      setErrors(["Escolha o trabalhador."])
      return
    }

    try {
      setSaving(true)
      // Completa no cadastro os dados que faltavam nos responsáveis marcados (ex.: importados do eSocial)
      for (const id of respSelecionados) {
        const f = respEdicoes[id]
        const r = responsaveis.find((x) => x.id === id)
        if (!f || !r) continue
        const atual = respForm(r)
        if (JSON.stringify(atual) === JSON.stringify(f)) continue
        const { error } = await db
          .from("responsaveis_registros_ambientais")
          .update({
            nome: f.nome.trim() || r.nome,
            ide_oc: f.ideOC || null,
            dsc_oc: f.ideOC === "9" ? f.dscOC.trim() || null : null,
            nr_oc: f.nrOC.trim() || null,
            uf_oc: f.ufOC || null,
          })
          .eq("id", id)
        if (error) throw new Error(`Não foi possível atualizar o responsável: ${error.message}`)
      }

      await createS2240Event({
        empresaId: t.empresaId,
        funcionarioId: t.funcionarioId,
        matricula: t.matricula.trim() || null,
        ambienteId: ambienteId && ambienteId !== NOVO ? ambienteId : null,
        novoAmbiente: ambienteId === NOVO ? novoAmb : null,
        dtIniCondicao: dtIni,
        dtFimCondicao: dtFim || null,
        dscAtivDes,
        agentes: agentes.map((a) => {
          if (a.codAgNoc === AUSENCIA) return { codAgNoc: AUSENCIA }
          return {
            codAgNoc: a.codAgNoc.trim(),
            dscAgNoc: a.dscAgNoc,
            tpAval: a.tpAval || null,
            intConc: toNumber(a.intConc),
            limTol: toNumber(a.limTol),
            unMed: a.unMed ? Number(a.unMed) : null,
            tecMedicao: a.tecMedicao,
            nrProcJud: a.nrProcJud || null,
            utilizEPC: a.utilizEPC,
            eficEpc: a.eficEpc || null,
            utilizEPI: a.utilizEPI,
            eficEpi: a.eficEpi || null,
            epis: a.epis.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean),
            epiCompl: a.utilizEPI === "2" ? a.epiCompl : null,
          }
        }),
        responsavelIds: respSelecionados,
        novoResponsavel: novoResp.ativo
          ? {
              nome: novoResp.nome,
              cpf: novoResp.cpf,
              ideOC: novoResp.ideOC as "1" | "4" | "9",
              dscOC: novoResp.dscOC || null,
              nrOC: novoResp.nrOC,
              ufOC: novoResp.ufOC,
            }
          : null,
        obsCompl: obs || null,
        eventoAlvoId: retificarEventoId ?? null,
      })
      rascunhos.concluir()
      toast.success(
        retificando
          ? "Retificação gerada. Ela está em Prontos para enviar; ao ser aceita, substitui o evento original."
          : "Evento S-2240 gerado. Ele está na lista de eventos, pronto para enviar."
      )
      limpar()
      onCreated?.()
      onClose()
    } catch (err: any) {
      setErrors(err.errors?.length ? err.errors : [err.message || "Erro ao gerar o evento."])
      document.getElementById("s2240-erros")?.scrollIntoView({ behavior: "smooth" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && fechar()}>
      <DialogContent className={`w-[calc(100vw-2rem)] max-w-4xl sm:max-w-4xl max-h-[90dvh] overflow-y-auto overflow-x-hidden bg-background ${MODAL_RESPONSIVO}`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Wind className="w-5 h-5 text-brand" />
            {retificando ? "Retificar S-2240" : "S-2240 · Condições ambientais do trabalho"}
          </DialogTitle>
          <DialogDescription>
            {retificando
              ? "Corrija o que estiver errado. A retificação substitui o evento já aceito pelo eSocial; ela é validada ao gerar e enviada depois, pela lista de eventos."
              : "Informe a que agentes nocivos o trabalhador fica exposto. O evento é validado ao gerar e enviado depois, pela lista de eventos."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {retificando ? (
            <div className="rounded-lg border border-info/25 bg-info/8 px-4 py-3 text-sm text-foreground">
              Retificando o evento de recibo <span className="font-mono">{reciboOriginal ?? "…"}</span>. Quando o eSocial aceitar, o original
              fica como “Substituído”.
            </div>
          ) : (
            <RascunhosSalvos rascunhos={rascunhos.outros} onContinuar={continuarRascunho} onDescartar={rascunhos.descartar} />
          )}

          <div id="s2240-erros">
            <ErrorList errors={errors} />
          </div>

          <TrabalhadorSection t={t} />

          {anterior && (
            <div className="rounded-lg border border-info/25 bg-info/8 px-4 py-3 text-sm text-foreground">
              Este vínculo já tem S-2240 com início em <strong>{dataBR(anterior.dtIni)}</strong> ({anterior.status}). Um novo
              evento registra uma <strong>mudança</strong> nas condições a partir da nova data de início.
            </div>
          )}

          <Section title="Período" description="A partir de quando o trabalhador fica nessas condições.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Começa em *">
                <TextInput type="date" value={dtIni} onChange={(e) => setDtIni(e.target.value)} required />
                <Ajuda>
                  {anterior
                    ? "Informe a data em que as condições mudaram. "
                    : dtSugerida
                      ? `Sugerida: ${dtSugerida === admissao ? "a admissão" : "o início das obrigações de SST da empresa"} (${dataBR(dtSugerida)}). `
                      : ""}
                  Não pode ser antes da admissão nem passar de 30 dias à frente de hoje.
                </Ajuda>
              </Field>
              <Field label="Termina em">
                <TextInput type="date" value={dtFim} onChange={(e) => setDtFim(e.target.value)} />
                <Ajuda>Deixe em branco se a condição continua.</Ajuda>
              </Field>
            </div>
          </Section>

          <Section title="Onde e o que faz" description="Ambiente de trabalho (cadastrado em Ambientes e responsáveis) e atividades do trabalhador.">
            <Field label="Ambiente de trabalho *">
              <Choice
                value={ambienteId}
                onChange={setAmbienteId}
                options={[...ambientes.map((a) => [a.id, a.nome === a.dsc_setor ? a.nome : `${a.nome} · ${a.dsc_setor}`] as const), [NOVO, "+ Cadastrar novo ambiente"] as const]}
                placeholder={t.empresaId ? "Selecione" : "Escolha a empresa primeiro"}
              />
            </Field>
            {ambienteId === NOVO && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg bg-muted/60 p-4">
                <Field label="O local é *">
                  <Choice
                    value={novoAmb.localAmb}
                    onChange={(v) => setNovoAmb({ ...novoAmb, localAmb: v })}
                    options={[["1", "Estabelecimento do próprio empregador"], ["2", "Estabelecimento de terceiros"]]}
                  />
                </Field>
                <Field label="Setor *">
                  <TextInput value={novoAmb.dscSetor} onChange={(e) => setNovoAmb({ ...novoAmb, dscSetor: e.target.value })} maxLength={100} placeholder="Ex.: Unidade Básica de Saúde - Recepção" />
                </Field>
                <Field label="Tipo de inscrição do local *">
                  <Choice value={novoAmb.tpInsc} onChange={(v) => setNovoAmb({ ...novoAmb, tpInsc: v })} options={[["1", "CNPJ"], ["3", "CAEPF"], ["4", "CNO"]]} />
                </Field>
                <Field label="Número da inscrição *">
                  <TextInput value={novoAmb.nrInsc} onChange={(e) => setNovoAmb({ ...novoAmb, nrInsc: e.target.value })} placeholder="CNPJ do estabelecimento (14 dígitos)" />
                </Field>
              </div>
            )}
            <Field label="Atividades desempenhadas *">
              <Textarea
                value={dscAtivDes}
                onChange={(e) => setDscAtivDes(e.target.value)}
                maxLength={999}
                placeholder="Ex.: Realizar atendimento ao público, organizar prontuários, aplicar vacinas…"
                className="min-h-[80px]"
              />
              <Ajuda>Descreva o que o trabalhador faz, com verbos no infinitivo.</Ajuda>
            </Field>
          </Section>

          <Section
            title="Agentes nocivos"
            description="Riscos a que o trabalhador fica exposto (Tabela 24 do eSocial). Sem exposição, informe 09.01.001 - Ausência de agente nocivo."
          >
            {agentes.map((a, i) => {
              const ausencia = a.codAgNoc === AUSENCIA
              return (
                <div key={i} className="space-y-4 p-4 rounded-lg border border-border bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">Agente {i + 1}</span>
                    {agentes.length > 1 && (
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Remover agente" onClick={() => setAgentes(agentes.filter((_, idx) => idx !== i))}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="Agente nocivo *" className="md:col-span-2">
                      <TabelaInput
                        tabela="24"
                        value={a.codAgNoc}
                        onChange={(codigo, item) =>
                          updateAgente(i, {
                            codAgNoc: codigo,
                            dscAgNoc: codigo === AUSENCIA ? "" : item && !a.dscAgNoc ? item.descricao.slice(0, 100) : a.dscAgNoc,
                          })
                        }
                        placeholder="Digite: ruído, calor, sílica, biológico, 09.01.001…"
                      />
                    </Field>
                    {!ausencia && a.codAgNoc && (
                      <Field label={EXIGE_DSC_AGENTE.includes(a.codAgNoc) ? "Descrição do agente *" : "Descrição do agente"}>
                        <TextInput value={a.dscAgNoc} onChange={(e) => updateAgente(i, { dscAgNoc: e.target.value })} maxLength={100} />
                      </Field>
                    )}
                  </div>

                  {ausencia && <Ajuda>Sem agente nocivo não há mais nada a informar sobre riscos e proteção.</Ajuda>}

                  {!ausencia && a.codAgNoc && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Field label="Como o risco foi avaliado? *">
                          <Choice
                            value={a.tpAval}
                            onChange={(v) => updateAgente(i, { tpAval: v as AgenteForm["tpAval"] })}
                            options={[["1", "Quantitativa (houve medição)"], ["2", "Qualitativa (sem medição)"]]}
                          />
                        </Field>
                        {a.tpAval === "1" && (
                          <>
                            <Field label="Valor medido *">
                              <TextInput value={a.intConc} onChange={(e) => updateAgente(i, { intConc: e.target.value })} inputMode="decimal" placeholder="Ex.: 87,5" />
                            </Field>
                            <Field label="Unidade *">
                              <Choice value={a.unMed} onChange={(v) => updateAgente(i, { unMed: v })} options={UNIDADES} />
                            </Field>
                            {/* Leiaute: limite de tolerância só para sílica livre e calor */}
                            {EXIGE_LIM_TOL.includes(a.codAgNoc) && (
                              <Field label="Limite de tolerância *">
                                <TextInput value={a.limTol} onChange={(e) => updateAgente(i, { limTol: e.target.value })} inputMode="decimal" />
                              </Field>
                            )}
                            <Field label="Técnica de medição *" className="md:col-span-2">
                              <TextInput value={a.tecMedicao} onChange={(e) => updateAgente(i, { tecMedicao: e.target.value })} maxLength={40} placeholder="Ex.: NHO 01 - dosimetria" />
                            </Field>
                          </>
                        )}
                        {a.codAgNoc === "05.01.001" && (
                          <Field label="Nº do processo judicial/administrativo *">
                            <TextInput value={a.nrProcJud} onChange={(e) => updateAgente(i, { nrProcJud: e.target.value })} />
                          </Field>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-4">
                          <Field label="A empresa adota proteção coletiva (EPC) para este risco? *">
                            <Choice
                              value={a.utilizEPC}
                              onChange={(v) => updateAgente(i, { utilizEPC: v as AgenteForm["utilizEPC"], eficEpc: v === "2" ? a.eficEpc : "" })}
                              options={[["2", "Sim, adota EPC"], ["1", "Não adota"], ["0", "Não se aplica"]]}
                            />
                          </Field>
                          {a.utilizEPC === "2" && (
                            <Field label="O EPC elimina ou neutraliza o risco? *">
                              <Choice value={a.eficEpc} onChange={(v) => updateAgente(i, { eficEpc: v as SN })} options={SIM_NAO} />
                            </Field>
                          )}
                        </div>
                        <div className="space-y-4">
                          <Field label="O trabalhador usa EPI para este risco? *">
                            <Choice
                              value={a.utilizEPI}
                              onChange={(v) => updateAgente(i, { utilizEPI: v as AgenteForm["utilizEPI"], eficEpi: v === "2" ? a.eficEpi : "" })}
                              options={[["2", "Sim, usa EPI"], ["1", "Não usa"], ["0", "Não se aplica"]]}
                            />
                          </Field>
                          {a.utilizEPI === "2" && (
                            <Field label="O EPI neutraliza o risco? *">
                              <Choice value={a.eficEpi} onChange={(v) => updateAgente(i, { eficEpi: v as SN })} options={SIM_NAO} />
                            </Field>
                          )}
                        </div>
                      </div>

                      {a.utilizEPI === "2" && (
                        <div className="space-y-4 rounded-lg bg-card border border-border p-4">
                          <Field label="Certificado de Aprovação (CA) dos EPIs *">
                            <TextInput value={a.epis} onChange={(e) => updateAgente(i, { epis: e.target.value })} placeholder="Ex.: 12345, 67890" />
                            <Ajuda>Separe por vírgula. Clique num EPI cadastrado para incluir o CA.</Ajuda>
                          </Field>
                          {episEmpresa.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {episEmpresa.map((epi) => (
                                <Button
                                  key={epi.id}
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const atuais = a.epis.split(",").map((s) => s.trim()).filter(Boolean)
                                    if (!atuais.includes(epi.certificado_aprovacao)) updateAgente(i, { epis: [...atuais, epi.certificado_aprovacao].join(", ") })
                                  }}
                                >
                                  <Plus className="w-3 h-3" /> {epi.nome} (CA {epi.certificado_aprovacao})
                                </Button>
                              ))}
                            </div>
                          )}
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-[0.06em] pt-1">Requisitos da NR-06</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3">
                            {REQUISITOS_EPI.map(([key, label]) => (
                              <Field key={key} label={label}>
                                <Choice value={a.epiCompl[key]} onChange={(v) => updateAgente(i, { epiCompl: { ...a.epiCompl, [key]: v as SN } })} options={SIM_NAO} />
                              </Field>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )
            })}
            {!somenteAusencia && (
              <Button type="button" variant="outline" size="sm" onClick={() => setAgentes([...agentes, novoAgente()])}>
                <Plus className="w-4 h-4" /> Adicionar outro agente
              </Button>
            )}
          </Section>

          <Section
            title="Responsável técnico"
            description={
              somenteAusencia
                ? "Opcional quando não há agente nocivo."
                : "Engenheiro ou médico do trabalho que assina o LTCAT/PGR. Obrigatório quando há agente nocivo."
            }
          >
            <div className="space-y-2">
              {responsaveis.map((r) => {
                const f = respEdicoes[r.id] ?? respForm(r)
                const falta = faltando(f)
                const marcado = respSelecionados.includes(r.id)
                const aberto = editando === r.id || (marcado && falta.length > 0 && !somenteAusencia)
                return (
                  <div key={r.id} className={cn("rounded-lg border transition-colors", marcado ? "border-primary/40 bg-card" : "border-border bg-card")}>
                    <label className="flex items-center gap-3 px-4 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-[var(--primary)]"
                        checked={marcado}
                        onChange={(e) =>
                          setRespSelecionados(e.target.checked ? [...respSelecionados, r.id] : respSelecionados.filter((x) => x !== r.id))
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate">{f.nome || "Nome não informado"}</p>
                        <p className="text-xs text-muted-foreground">
                          CPF {fmtCpf(r.cpf)}
                          {f.ideOC && f.nrOC ? ` · ${rotuloOrgao(f)} ${f.nrOC}${f.ufOC ? `/${f.ufOC}` : ""}` : ""}
                        </p>
                      </div>
                      {falta.length ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
                          <AlertTriangle className="w-3.5 h-3.5" /> Falta: {falta.join(", ")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completo
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Editar dados do responsável"
                        onClick={(e) => {
                          e.preventDefault()
                          setEditando(editando === r.id ? null : r.id)
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    </label>
                    {aberto && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 px-4 pb-4 pt-1 border-t border-border">
                        <Field label="Nome completo *" className="md:col-span-4">
                          <TextInput value={f.nome} onChange={(e) => setRespEdicoes({ ...respEdicoes, [r.id]: { ...f, nome: e.target.value } })} maxLength={70} />
                        </Field>
                        <Field label="Órgão de classe *">
                          <Choice value={f.ideOC} onChange={(v) => setRespEdicoes({ ...respEdicoes, [r.id]: { ...f, ideOC: v } })} options={ORGAOS} />
                        </Field>
                        {f.ideOC === "9" && (
                          <Field label="Sigla do órgão *">
                            <TextInput value={f.dscOC} onChange={(e) => setRespEdicoes({ ...respEdicoes, [r.id]: { ...f, dscOC: e.target.value } })} maxLength={20} placeholder="Ex.: CRQ" />
                          </Field>
                        )}
                        <Field label="Nº de inscrição *">
                          <TextInput value={f.nrOC} onChange={(e) => setRespEdicoes({ ...respEdicoes, [r.id]: { ...f, nrOC: e.target.value } })} maxLength={14} />
                        </Field>
                        <Field label="UF *">
                          <Choice value={f.ufOC} onChange={(v) => setRespEdicoes({ ...respEdicoes, [r.id]: { ...f, ufOC: v } })} options={UFS.map((u) => [u, u] as const)} />
                        </Field>
                        <p className="md:col-span-4 text-xs text-muted-foreground">Esses dados ficam salvos no cadastro do responsável ao gerar o evento.</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {!novoResp.ativo ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setNovoResp({ ...novoResp, ativo: true })}>
                <Plus className="w-4 h-4" /> Cadastrar outro responsável
              </Button>
            ) : (
              <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-foreground">Novo responsável</p>
                  {responsaveis.length > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setNovoResp(NOVO_RESP_VAZIO)}>
                      Cancelar
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Field label="Nome completo *" className="md:col-span-3">
                    <TextInput value={novoResp.nome} onChange={(e) => setNovoResp({ ...novoResp, nome: e.target.value })} maxLength={70} />
                  </Field>
                  <Field label="CPF *">
                    <TextInput value={novoResp.cpf} onChange={(e) => setNovoResp({ ...novoResp, cpf: e.target.value })} inputMode="numeric" />
                  </Field>
                  <Field label="Órgão de classe *">
                    <Choice value={novoResp.ideOC} onChange={(v) => setNovoResp({ ...novoResp, ideOC: v })} options={ORGAOS} />
                  </Field>
                  {novoResp.ideOC === "9" && (
                    <Field label="Sigla do órgão *">
                      <TextInput value={novoResp.dscOC} onChange={(e) => setNovoResp({ ...novoResp, dscOC: e.target.value })} maxLength={20} />
                    </Field>
                  )}
                  <Field label="Nº de inscrição *">
                    <TextInput value={novoResp.nrOC} onChange={(e) => setNovoResp({ ...novoResp, nrOC: e.target.value })} maxLength={14} />
                  </Field>
                  <Field label="UF *">
                    <Choice value={novoResp.ufOC} onChange={(v) => setNovoResp({ ...novoResp, ufOC: v })} options={UFS.map((u) => [u, u] as const)} />
                  </Field>
                </div>
              </div>
            )}
          </Section>

          <Section title="Observações" description="Opcional. Informações complementares sobre as condições do trabalho.">
            <Textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={999} className="min-h-[72px]" />
          </Section>

          <RodapeFormulario salvoEm={rascunhos.salvoEm} saving={saving} rotuloGerar={retificando ? "Gerar retificação" : "Gerar S-2240"} onFechar={fechar} onSalvarRascunho={salvarRascunho} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
