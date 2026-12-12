import { ambienteAtual, cleanInscricao, eventNamespace, generateEventId, isValidCnpj } from "../common"
import { DATE, UFS, buildBaseXml, optTag, tag, validateBase, type EventoSstBase } from "../sst-common"

/**
 * S-2221 - Exame Toxicológico do Motorista Profissional Empregado (evtToxic), leiaute S-1.3.
 * Só para empregados (categoria 1XX) com matrícula do S-2200/S-2190.
 */

/** Conteúdo do exame, gravado em toxicologicos.dados. */
export interface ToxicologicoDados {
  dtExame: string
  cnpjLab: string
  /** Código do exame: 2 letras + 9 algarismos (ex.: AB123456789) */
  codSeqExame: string
  nmMed: string
  nrCRM?: string | null
  ufCRM?: string | null
}

export interface S2221Data extends EventoSstBase {
  toxicologico: ToxicologicoDados
}

export const COD_SEQ_EXAME = /^[A-Za-z]{2}\d{9}$/

/** A Lei 13.103/2015 exige novo exame periódico ao menos a cada 2 anos e 6 meses. */
export const MESES_VALIDADE_TOXICOLOGICO = 30

export function validateS2221(d: S2221Data, hoje = new Date().toISOString().slice(0, 10)): string[] {
  const e: string[] = []
  validateBase(d, e)
  if (!d.trabalhador.matricula) {
    e.push("O S-2221 exige a matrícula do trabalhador (a mesma do S-2200). Trabalhador sem vínculo de emprego não envia este evento.")
  }
  if (d.trabalhador.codCateg && !d.trabalhador.codCateg.startsWith("1")) {
    e.push("O S-2221 só vale para empregados (categoria 1XX).")
  }
  const t = d.toxicologico
  if (!DATE.test(t.dtExame || "")) e.push("Data do exame inválida.")
  else if (t.dtExame > hoje) e.push("A data do exame não pode ser futura.")
  if (!isValidCnpj(t.cnpjLab || "")) e.push("CNPJ do laboratório inválido.")
  if (!COD_SEQ_EXAME.test((t.codSeqExame || "").trim())) {
    e.push("Código do exame inválido: deve ter 2 letras seguidas de 9 números (ex.: AB123456789).")
  }
  if (!t.nmMed?.trim() || t.nmMed.trim().length < 2) e.push("Informe o nome do médico.")
  if (t.nrCRM && t.nrCRM.length > 10) e.push("CRM do médico com mais de 10 caracteres.")
  // Leiaute: CRM e UF só são dispensados quando o trabalhador mora no exterior
  if (!t.nrCRM?.trim() || !t.ufCRM) e.push("Informe o CRM e a UF do CRM do médico.")
  if (t.ufCRM && !UFS.includes(t.ufCRM)) e.push("UF do CRM do médico inválida.")
  return e
}

export function buildS2221XML(d: S2221Data, verProc = process.env.ESOCIAL_VER_PROC || "1.0.0"): { id: string; xml: string } {
  const id = generateEventId(d.empregador)
  const t = d.toxicologico
  let x = `<eSocial xmlns="${eventNamespace("evtToxic")}"><evtToxic Id="${id}">`
  // ideVinculo do S-2221 só aceita matrícula (validateS2221 garante que ela existe)
  x += buildBaseXml({ ...d, trabalhador: { ...d.trabalhador, codCateg: null } }, ambienteAtual().tpAmb, verProc)
  x += "<toxicologico>"
  x += tag("dtExame", t.dtExame)
  x += tag("cnpjLab", cleanInscricao(t.cnpjLab))
  x += tag("codSeqExame", t.codSeqExame.trim().toUpperCase())
  x += tag("nmMed", t.nmMed.trim())
  x += optTag("nrCRM", t.nrCRM?.trim())
  x += optTag("ufCRM", t.ufCRM)
  x += "</toxicologico></evtToxic></eSocial>"
  return { id, xml: x }
}
