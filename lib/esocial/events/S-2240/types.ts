import type { EmpregadorIde } from "../common"

/** Dados do evento S-2240 (evtExpRisco), já no vocabulário do leiaute. */
export interface S2240Data {
  empregador: EmpregadorIde
  indRetif: "1" | "2"
  nrRecibo?: string | null
  trabalhador: {
    cpf: string
    matricula?: string | null
    codCateg?: string | null
  }
  dtIniCondicao: string // AAAA-MM-DD
  dtFimCondicao?: string | null
  ambientes: S2240Ambiente[]
  dscAtivDes: string
  agentes: S2240Agente[]
  responsaveis: S2240Responsavel[]
  obsCompl?: string | null
}

export interface S2240Ambiente {
  localAmb: "1" | "2"
  dscSetor: string
  tpInsc: "1" | "3" | "4"
  nrInsc: string
}

export interface S2240Agente {
  codAgNoc: string
  dscAgNoc?: string | null
  tpAval?: "1" | "2" | null
  intConc?: number | null
  limTol?: number | null
  unMed?: number | null
  tecMedicao?: string | null
  nrProcJud?: string | null
  epcEpi?: {
    utilizEPC: "0" | "1" | "2"
    eficEpc?: "S" | "N" | null
    utilizEPI: "0" | "1" | "2"
    eficEpi?: "S" | "N" | null
    epis: string[] // docAval (CA)
    epiCompl?: {
      medProtecao: "S" | "N"
      condFuncto: "S" | "N"
      usoInint: "S" | "N"
      przValid: "S" | "N"
      periodicTroca: "S" | "N"
      higienizacao: "S" | "N"
    } | null
  } | null
}

export interface S2240Responsavel {
  cpfResp: string
  ideOC?: "1" | "4" | "9" | null
  dscOC?: string | null
  nrOC?: string | null
  ufOC?: string | null
}

export const COD_AUSENCIA_AGENTE = "09.01.001"

// limTol: obrigatório e EXCLUSIVO para sílica livre e calor, em avaliação quantitativa
export const EXIGE_LIM_TOL = ["01.18.001", "02.01.014"]
// dscAgNoc: obrigatório só para estes códigos (para os demais é opcional)
export const EXIGE_DSC_AGENTE = [
  "01.01.001", "01.02.001", "01.03.001", "01.04.001", "01.05.001", "01.06.001", "01.07.001", "01.08.001", "01.09.001",
  "01.10.001", "01.12.001", "01.13.001", "01.14.001", "01.15.001", "01.16.001", "01.17.001", "01.18.001", "05.01.001",
]
