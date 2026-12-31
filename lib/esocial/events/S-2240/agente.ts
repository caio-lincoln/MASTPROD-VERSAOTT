import { COD_AUSENCIA_AGENTE, EXIGE_DSC_AGENTE, EXIGE_LIM_TOL } from "./types.ts"

/** Agente nocivo como fica gravado no GHE (mesmo formato de entrada do S-2240). */
export interface AgenteGravado {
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
}

const semNumero = (v: number | null | undefined) => v === null || v === undefined || Number.isNaN(v)

/** O que falta em um agente para o S-2240 aceitar. Lista vazia = completo. */
export function faltasAgente(a: AgenteGravado): string[] {
  if (!a.codAgNoc) return ["código"]
  if (a.codAgNoc === COD_AUSENCIA_AGENTE) return []
  const f: string[] = []
  if (EXIGE_DSC_AGENTE.includes(a.codAgNoc) && !a.dscAgNoc?.trim()) f.push("descrição")
  if (!a.tpAval) f.push("tipo de avaliação")
  if (a.tpAval === "1") {
    if (semNumero(a.intConc)) f.push("valor medido")
    if (!a.unMed) f.push("unidade")
    if (!a.tecMedicao?.trim()) f.push("técnica de medição")
    if (EXIGE_LIM_TOL.includes(a.codAgNoc) && semNumero(a.limTol)) f.push("limite de tolerância")
  }
  if (a.codAgNoc === "05.01.001" && !a.nrProcJud?.trim()) f.push("nº do processo")
  if (!a.utilizEPC) f.push("EPC")
  if (a.utilizEPC === "2" && !a.eficEpc) f.push("eficácia do EPC")
  if (!a.utilizEPI) f.push("EPI")
  if (a.utilizEPI === "2") {
    if (!a.eficEpi) f.push("eficácia do EPI")
    if (!a.epis?.length) f.push("CA dos EPIs")
  }
  return f
}
