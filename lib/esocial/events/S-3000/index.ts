import { ambienteAtual, escapeXml, eventNamespace, generateEventId, onlyDigits, type EmpregadorIde } from "../common"
import { RECIBO } from "../sst-common"

/**
 * S-3000 - Exclusão de eventos (evtExclusao), leiaute S-1.3.
 * Anula um evento já aceito pelo eSocial a partir do recibo dele.
 */
export interface S3000Data {
  empregador: EmpregadorIde
  /** Tipo do evento excluído (ex.: S-2240) */
  tpEvento: string
  /** Recibo do evento excluído */
  nrRecEvt: string
  /** CPF do trabalhador (obrigatório para eventos não periódicos S-2190 a S-2420) */
  cpfTrab: string | null
}

const tag = (name: string, value: unknown) => `<${name}>${escapeXml(value)}</${name}>`

const NAO_PERIODICO = (tp: string) => {
  const n = Number(tp.replace(/\D/g, ""))
  return n >= 2190 && n <= 2420
}

export function validateS3000(d: S3000Data): string[] {
  const e: string[] = []
  if (!/^S-\d{4}$/.test(d.tpEvento)) e.push("Tipo do evento excluído inválido.")
  if (!RECIBO.test(d.nrRecEvt || "")) e.push("Recibo do evento excluído inválido.")
  if (NAO_PERIODICO(d.tpEvento) && onlyDigits(d.cpfTrab).length !== 11) e.push("CPF do trabalhador obrigatório para excluir este evento.")
  return e
}

export function buildS3000XML(d: S3000Data, verProc = process.env.ESOCIAL_VER_PROC || "1.0.0"): { id: string; xml: string } {
  const id = generateEventId(d.empregador)
  let x = `<eSocial xmlns="${eventNamespace("evtExclusao")}">`
  x += `<evtExclusao Id="${id}">`
  x += "<ideEvento>"
  x += tag("tpAmb", ambienteAtual().tpAmb)
  x += tag("procEmi", "1")
  x += tag("verProc", verProc)
  x += "</ideEvento>"
  x += `<ideEmpregador>${tag("tpInsc", d.empregador.tpInsc)}${tag("nrInsc", d.empregador.nrInsc)}</ideEmpregador>`
  x += "<infoExclusao>"
  x += tag("tpEvento", d.tpEvento)
  x += tag("nrRecEvt", d.nrRecEvt)
  if (NAO_PERIODICO(d.tpEvento) && d.cpfTrab) x += `<ideTrabalhador>${tag("cpfTrab", onlyDigits(d.cpfTrab))}</ideTrabalhador>`
  x += "</infoExclusao>"
  x += "</evtExclusao></eSocial>"
  return { id, xml: x }
}
