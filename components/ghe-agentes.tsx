"use client"

import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Ajuda, Choice, Field, SIM_NAO, TabelaInput, TextInput } from "@/components/esocial-form-parts"
import { REQUISITOS_EPI, UNIDADES } from "@/components/event-s2240-modal"
import { EXIGE_DSC_AGENTE, EXIGE_LIM_TOL } from "@/lib/esocial/events/S-2240/validator"

/** Editor dos agentes nocivos de um GHE, usado no cadastro de GHE e na importação do PGR. */

type SN = "S" | "N" | ""
type Req = (typeof REQUISITOS_EPI)[number][0]

export interface Agente {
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

export interface AgenteForm {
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

const AUSENCIA = "09.01.001"
const REQ_VAZIO = Object.fromEntries(REQUISITOS_EPI.map(([k]) => [k, "S"])) as Record<Req, SN>
const numBR = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","))
const num = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : null)

export const agenteVazio = (codigo = ""): AgenteForm => ({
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

export const paraForm = (a: Agente): AgenteForm => ({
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

export function deForm(a: AgenteForm): Agente {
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

export function EditorAgentes({ agentes, onChange: setAgentes }: { agentes: AgenteForm[]; onChange: (a: AgenteForm[]) => void }) {
  const upd = (i: number, p: Partial<AgenteForm>) => setAgentes(agentes.map((a, idx) => (idx === i ? { ...a, ...p } : a)))
  const semAgente = agentes.length === 1 && agentes[0].codAgNoc === AUSENCIA

  return (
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
  )
}
