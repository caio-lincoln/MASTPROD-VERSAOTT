/**
 * Regras compartilhadas pelos eventos do eSocial (leiaute S-1.3).
 */

/** Versão de leiaute aceita em produção (S-1.2 deixou de ser recebida em 03/02/2025). */
export const LEIAUTE_VERSION = "v_S_01_03_00"

export function eventNamespace(evento: string): string {
  return `http://www.esocial.gov.br/schema/evt/${evento}/${LEIAUTE_VERSION}`
}

/** Grupo do lote (envioLoteEventos/@grupo): 1 = tabelas, 2 = não periódicos, 3 = periódicos. */
export function loteGroupFor(tipoEvento: string): "1" | "2" | "3" {
  const code = Number(tipoEvento.replace(/\D/g, ""))
  if (code >= 1000 && code < 1100) return "1"
  if (code >= 1200 && code < 1300) return "3"
  return "2"
}

// Naturezas jurídicas (administração pública) que usam o CNPJ completo como identificação
const NAT_JURID_CNPJ_COMPLETO = ["1015", "1040", "1074", "1163", "1341"]

export interface EmpregadorIde {
  tpInsc: "1" | "2"
  /** Valor de ideEmpregador/nrInsc: raiz do CNPJ (8), CNPJ completo (14) ou CPF (11) */
  nrInsc: string
  /** Documento completo (14 ou 11 dígitos) */
  documento: string
}

/**
 * Remove a pontuação de CNPJ/CPF/CNO preservando letras: desde 01/07/2026 o CNPJ pode ser
 * alfanumérico (12 posições [A-Z0-9] + 2 dígitos verificadores).
 */
export function cleanInscricao(value: unknown): string {
  return String(value ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase()
}

export const CNPJ_PATTERN = /^[A-Z0-9]{12}\d{2}$/

export function empregadorIde(cnpjOuCpf: string, naturezaJuridica?: string | null): EmpregadorIde {
  const documento = cleanInscricao(cnpjOuCpf)
  if (/^\d{11}$/.test(documento)) {
    return { tpInsc: "2", nrInsc: documento, documento }
  }
  if (!CNPJ_PATTERN.test(documento)) {
    throw new Error("CNPJ/CPF do empregador inválido.")
  }
  const natJurid = String(naturezaJuridica || "").replace(/\D/g, "")
  const completo = NAT_JURID_CNPJ_COMPLETO.includes(natJurid)
  return { tpInsc: "1", nrInsc: completo ? documento : documento.slice(0, 8), documento }
}

// Sequencial do Id dentro do mesmo segundo: crescente para não repetir em lotes rápidos
// (um sorteio aleatório colidia ao gerar dezenas de eventos no mesmo segundo)
let ultimoStamp = ""
let ultimoSeq = 0

/**
 * Id do evento: "ID" + tpInsc(1) + nrInsc(14, completado com zeros à direita)
 * + AAAAMMDDHHMMSS + sequencial(5) = 36 caracteres.
 */
export function generateEventId(ide: EmpregadorIde, now = new Date(), seq?: number): string {
  const nr = ide.nrInsc.padEnd(14, "0")
  const pad = (n: number, len = 2) => String(n).padStart(len, "0")
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  if (seq === undefined) {
    if (stamp === ultimoStamp && ultimoSeq < 99999) ultimoSeq++
    else {
      // início aleatório reduz colisão entre processos diferentes no mesmo segundo
      ultimoStamp = stamp
      ultimoSeq = Math.floor(Math.random() * 50000) + 1
    }
    seq = ultimoSeq
  }
  const sequencial = pad(seq, 5)
  const id = `ID${ide.tpInsc}${nr}${stamp}${sequencial}`
  if (id.length !== 36) {
    throw new Error(`Id de evento com tamanho inválido (${id.length}).`)
  }
  return id
}

/** tpAmb a partir de ESOCIAL_AMBIENTE: "producao" => 1, qualquer outro => 2 (produção restrita). */
export function ambienteAtual(): { tpAmb: "1" | "2"; environment: "production" | "homologation" } {
  const raw = (process.env.ESOCIAL_AMBIENTE || "").toLowerCase()
  return raw === "producao" || raw === "production"
    ? { tpAmb: "1", environment: "production" }
    : { tpAmb: "2", environment: "homologation" }
}

export function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

/** Decimal no formato do XSD (ponto, até 4 casas, sem zeros supérfluos). */
export function formatDecimal(value: number | string): string {
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."))
  if (!Number.isFinite(n)) throw new Error(`Número inválido: ${value}`)
  return String(Number(n.toFixed(4)))
}

export function onlyDigits(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "")
}

/**
 * CNPJ numérico ou alfanumérico (12 posições [A-Z0-9] + 2 dígitos verificadores).
 * Cada caractere vale (código ASCII - 48) e os pesos 2..9 se repetem da direita para a esquerda.
 */
export function isValidCnpj(value: string): boolean {
  const cnpj = cleanInscricao(value)
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false
  const digit = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += (cnpj.charCodeAt(len - 1 - i) - 48) * (2 + (i % 8))
    const r = sum % 11
    return r < 2 ? 0 : 11 - r
  }
  return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13])
}

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false
  const digit = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i)
    const r = (sum * 10) % 11
    return r === 10 ? 0 : r
  }
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10])
}
