"use client"

import { MapPin, Wind, UserCheck, Stethoscope, FileText, AlertTriangle, ShieldCheck, FlaskConical } from "lucide-react"
import { DetailGrid, DetailItem, DetailSection, DetailText, ModalNotice } from "@/components/ui/modal"
import { itemDaTabela } from "@/lib/esocial/tabelas"
import { TIPOS_EXAME } from "@/lib/esocial/events/S-2220"

/*
 * Leitura do XML de um evento de SST em linguagem simples: o que vai (ou foi) declarado
 * ao eSocial. Usada nos detalhes do evento e na confirmação de envio.
 */

const AUSENCIA = "09.01.001"

const dataBR = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : null)
const fmtCpf = (c: string | null) => {
  const d = String(c ?? "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : c
}

function parse(xml: string | null): Document | null {
  if (!xml) return null
  try {
    const doc = new DOMParser().parseFromString(xml, "application/xml")
    return doc.getElementsByTagName("parsererror").length ? null : doc
  } catch {
    return null
  }
}

/** Primeiro elemento com o nome (ignora namespace). */
const el = (raiz: Document | Element | null, nome: string): Element | null => (raiz ? raiz.getElementsByTagNameNS("*", nome)[0] ?? null : null)
const els = (raiz: Document | Element | null, nome: string): Element[] => (raiz ? Array.from(raiz.getElementsByTagNameNS("*", nome)) : [])
const txt = (raiz: Document | Element | null, nome: string): string | null => el(raiz, nome)?.textContent?.trim() || null

const ORGAO: Record<string, string> = { "1": "CRM", "4": "CREA", "9": "Outro" }
const USO: Record<string, string> = { "0": "Não se aplica", "1": "Não utiliza", "2": "Utiliza" }
const LOCAL: Record<string, string> = { "1": "Estabelecimento do próprio empregador", "2": "Estabelecimento de terceiros" }

// ---------------------------------------------------------------------------
// S-2240
// ---------------------------------------------------------------------------

export interface ResumoS2240 {
  setor: string | null
  dtIni: string | null
  atividade: string | null
  agentes: string[]
  semAgente: boolean
  responsaveis: { cpf: string | null; nome: string | null; orgao: string | null }[]
}

export function resumoS2240(xml: string | null): ResumoS2240 | null {
  const d = parse(xml)
  if (!d) return null
  const agentes = els(d, "agNoc").map((a) => txt(a, "codAgNoc") ?? "")
  return {
    setor: txt(d, "dscSetor"),
    dtIni: txt(d, "dtIniCondicao"),
    atividade: txt(d, "dscAtivDes"),
    agentes,
    semAgente: agentes.length === 1 && agentes[0] === AUSENCIA,
    responsaveis: els(d, "respReg").map((r) => {
      const ide = txt(r, "ideOC")
      const nr = txt(r, "nrOC")
      return {
        cpf: txt(r, "cpfResp"),
        nome: txt(r, "nmResp"),
        orgao: ide && nr ? `${ide === "9" ? txt(r, "dscOC") ?? "Conselho" : ORGAO[ide]} ${nr}/${txt(r, "ufOC") ?? ""}` : null,
      }
    }),
  }
}

function ConteudoS2240({ doc }: { doc: Document }) {
  const amb = el(doc, "infoAmb")
  const agentes = els(doc, "agNoc")
  const semAgente = agentes.length === 1 && txt(agentes[0], "codAgNoc") === AUSENCIA
  const resp = els(doc, "respReg")

  return (
    <div className="space-y-6">
      <DetailSection title="Onde e o que faz" icon={MapPin}>
        <DetailGrid>
          <DetailItem label="Condição a partir de" value={dataBR(txt(doc, "dtIniCondicao"))} mono />
          <DetailItem label="Termina em" value={dataBR(txt(doc, "dtFimCondicao")) ?? "Continua"} mono />
          <DetailItem label="Setor" value={txt(amb, "dscSetor")} />
          <DetailItem label="Local" value={LOCAL[txt(amb, "localAmb") ?? ""] ?? txt(amb, "localAmb")} />
        </DetailGrid>
        {txt(doc, "dscAtivDes") && <DetailText>{txt(doc, "dscAtivDes")}</DetailText>}
      </DetailSection>

      <DetailSection title="Agentes nocivos (Tabela 24)" icon={Wind}>
        {semAgente ? (
          <ModalNotice tone="info" title="09.01.001 · Ausência de agente nocivo">
            O trabalhador não fica exposto a agentes físicos, químicos ou biológicos que deem direito a aposentadoria especial.
          </ModalNotice>
        ) : (
          <ul className="space-y-2">
            {agentes.map((a, i) => {
              const cod = txt(a, "codAgNoc") ?? ""
              const item = itemDaTabela("24", cod)
              const quant = txt(a, "tpAval") === "1"
              const epis = els(a, "docAval").map((e) => e.textContent?.trim()).filter(Boolean)
              return (
                <li key={i} className="rounded-lg border border-border bg-card px-4 py-3 space-y-1.5">
                  <p className="text-sm font-medium text-foreground">
                    {cod} · {txt(a, "dscAgNoc") ?? item?.descricao ?? "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {quant
                      ? `Avaliação quantitativa: ${txt(a, "intConc") ?? "—"}${txt(a, "limTol") ? ` (limite ${txt(a, "limTol")})` : ""} · ${txt(a, "tecMedicao") ?? ""}`
                      : "Avaliação qualitativa"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    EPC: {USO[txt(a, "utilizEPC") ?? ""] ?? "—"}
                    {txt(a, "eficEpc") ? ` (eficaz: ${txt(a, "eficEpc") === "S" ? "sim" : "não"})` : ""} · EPI: {USO[txt(a, "utilizEPI") ?? ""] ?? "—"}
                    {txt(a, "eficEpi") ? ` (eficaz: ${txt(a, "eficEpi") === "S" ? "sim" : "não"})` : ""}
                    {epis.length ? ` · CA ${epis.join(", ")}` : ""}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </DetailSection>

      <DetailSection title="Responsável pelos registros ambientais" icon={UserCheck}>
        {resp.length ? (
          <DetailGrid>
            {resp.map((r, i) => {
              const ide = txt(r, "ideOC")
              const nr = txt(r, "nrOC")
              return (
                <DetailItem
                  key={i}
                  full
                  label={txt(r, "nmResp") ?? `Responsável ${i + 1}`}
                  value={
                    <>
                      CPF {fmtCpf(txt(r, "cpfResp"))}
                      {ide && nr ? (
                        <span>
                          {" "}
                          · {ide === "9" ? txt(r, "dscOC") : ORGAO[ide]} {nr}/{txt(r, "ufOC")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground"> · sem órgão de classe{semAgente ? " (permitido sem agente nocivo)" : ""}</span>
                      )}
                    </>
                  }
                />
              )
            })}
          </DetailGrid>
        ) : (
          <ModalNotice tone="danger">Nenhum responsável informado.</ModalNotice>
        )}
      </DetailSection>

      {txt(doc, "obsCompl") && (
        <DetailSection title="Observações">
          <DetailText>{txt(doc, "obsCompl")}</DetailText>
        </DetailSection>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// S-2220
// ---------------------------------------------------------------------------

function ConteudoS2220({ doc }: { doc: Document }) {
  const tipo = TIPOS_EXAME.find(([v]) => v === txt(doc, "tpExameOcup"))?.[1]
  const exames = els(doc, "exame")
  const med = el(doc, "medico")
  return (
    <div className="space-y-6">
      <DetailSection title="Atestado de saúde ocupacional" icon={Stethoscope}>
        <DetailGrid>
          <DetailItem label="Motivo" value={tipo ?? txt(doc, "tpExameOcup")} />
          <DetailItem label="Data do ASO" value={dataBR(txt(doc, "dtAso"))} mono />
          <DetailItem label="Conclusão" value={txt(doc, "resAso") === "1" ? "Apto" : txt(doc, "resAso") === "2" ? "Inapto" : null} />
          <DetailItem label="Médico" value={med ? `${txt(med, "nmMed") ?? ""}${txt(med, "nrCRM") ? ` · CRM ${txt(med, "nrCRM")}/${txt(med, "ufCRM") ?? ""}` : ""}` : null} />
        </DetailGrid>
      </DetailSection>
      <DetailSection title={`Exames (${exames.length})`} icon={FileText}>
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {exames.map((x, i) => {
            const cod = txt(x, "procRealizado") ?? ""
            return (
              <li key={i} className="px-4 py-2.5 text-sm">
                <span className="text-foreground">
                  {cod} · {itemDaTabela("27", cod)?.descricao ?? "—"}
                </span>
                <span className="text-xs text-muted-foreground"> · {dataBR(txt(x, "dtExm"))}</span>
              </li>
            )
          })}
        </ul>
      </DetailSection>
    </div>
  )
}

// ---------------------------------------------------------------------------
// S-2221
// ---------------------------------------------------------------------------

function ConteudoS2221({ doc }: { doc: Document }) {
  const cnpj = txt(doc, "cnpjLab")
  return (
    <DetailSection title="Exame toxicológico" icon={FlaskConical}>
      <DetailGrid>
        <DetailItem label="Data do exame" value={dataBR(txt(doc, "dtExame"))} mono />
        <DetailItem label="Código do exame" value={txt(doc, "codSeqExame")} mono />
        <DetailItem label="CNPJ do laboratório" value={cnpj ? cnpj.replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})$/, "$1.$2.$3/$4-$5") : null} mono />
        <DetailItem label="Médico" value={`${txt(doc, "nmMed") ?? ""}${txt(doc, "nrCRM") ? ` · CRM ${txt(doc, "nrCRM")}/${txt(doc, "ufCRM") ?? ""}` : ""}` || null} />
      </DetailGrid>
    </DetailSection>
  )
}

// ---------------------------------------------------------------------------
// S-2210
// ---------------------------------------------------------------------------

function ConteudoS2210({ doc }: { doc: Document }) {
  const tipoAcid: Record<string, string> = { "1": "Típico", "2": "Doença", "3": "Trajeto" }
  const tipoCat: Record<string, string> = { "1": "Inicial", "2": "Reabertura", "3": "Comunicação de óbito" }
  const parte = txt(doc, "codParteAting")
  const lesao = txt(doc, "dscLesao")
  return (
    <div className="space-y-6">
      <DetailSection title="Acidente" icon={AlertTriangle}>
        <DetailGrid>
          <DetailItem label="Data" value={`${dataBR(txt(doc, "dtAcid")) ?? "—"}${txt(doc, "hrAcid") ? ` às ${txt(doc, "hrAcid")!.replace(/(\d{2})(\d{2})/, "$1:$2")}` : ""}`} mono />
          <DetailItem label="Tipo" value={tipoAcid[txt(doc, "tpAcid") ?? ""]} />
          <DetailItem label="CAT" value={tipoCat[txt(doc, "tpCat") ?? ""]} />
          <DetailItem label="Óbito" value={txt(doc, "indCatObito") === "S" ? "Sim" : "Não"} />
          <DetailItem label="Parte atingida" value={parte ? `${parte} · ${itemDaTabela("13", parte)?.descricao ?? ""}` : null} full />
          <DetailItem label="Natureza da lesão" value={lesao ? `${lesao} · ${itemDaTabela("17", lesao)?.descricao ?? ""}` : null} full />
        </DetailGrid>
        {txt(doc, "obsCAT") && <DetailText>{txt(doc, "obsCAT")}</DetailText>}
      </DetailSection>
      <DetailSection title="Atendimento" icon={ShieldCheck}>
        <DetailGrid>
          <DetailItem label="Data do atendimento" value={dataBR(txt(doc, "dtAtendimento"))} mono />
          <DetailItem label="CID" value={txt(doc, "codCID")} mono />
          <DetailItem label="Afastamento" value={txt(doc, "indAfast") === "S" ? "Sim" : txt(doc, "indAfast") === "N" ? "Não" : null} />
          <DetailItem label="Dias de tratamento" value={txt(doc, "durTrat")} mono />
        </DetailGrid>
      </DetailSection>
    </div>
  )
}

/** Conteúdo do evento em linguagem simples (ou nada, se o XML não puder ser lido). */
export function ConteudoEvento({ tipo, xml }: { tipo: string; xml: string | null }) {
  const doc = parse(xml)
  if (!doc) return null
  if (tipo === "S-2240") return <ConteudoS2240 doc={doc} />
  if (tipo === "S-2220") return <ConteudoS2220 doc={doc} />
  if (tipo === "S-2221") return <ConteudoS2221 doc={doc} />
  if (tipo === "S-2210") return <ConteudoS2210 doc={doc} />
  if (tipo === "S-3000")
    return (
      <DetailSection title="Exclusão de evento" icon={FileText}>
        <ModalNotice tone="warning" title={`Exclui o ${txt(doc, "tpEvento") ?? "evento"} no eSocial`}>
          Recibo do evento excluído: <span className="font-mono break-all">{txt(doc, "nrRecEvt")}</span>. Quando o eSocial aceitar, o evento original
          deixa de valer.
        </ModalNotice>
      </DetailSection>
    )
  return null
}
