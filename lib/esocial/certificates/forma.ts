/**
 * Forma de transmissão ao eSocial de cada empresa (ou órgão), usada na tela e no servidor:
 * - "proprio": o certificado é da própria empresa (mesmo CNPJ ou mesma raiz, no caso de filial);
 * - "procuracao": o certificado é de um procurador, que transmite por procuração eletrônica
 *   cadastrada pela empresa no e-CAC. O lote leva a empresa em ideEmpregador e o procurador
 *   em ideTransmissor.
 * null = não escolhida: vale o certificado padrão, seja de quem for.
 */
export type FormaTransmissao = "proprio" | "procuracao"

export const FORMAS_TRANSMISSAO: FormaTransmissao[] = ["proprio", "procuracao"]

export const ROTULO_FORMA: Record<FormaTransmissao, string> = {
  proprio: "Certificado do próprio órgão",
  procuracao: "Procuração eletrônica",
}

const limpo = (doc: string | null | undefined) => (doc ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase()

/** O titular do certificado é a própria empresa (mesmo documento, ou mesma raiz de CNPJ)? */
export function titularEhAEmpresa(titularDocumento: string | null | undefined, cnpjEmpresa: string | null | undefined): boolean {
  const t = limpo(titularDocumento)
  const c = limpo(cnpjEmpresa)
  if (!t || !c) return false
  return t === c || (t.length === 14 && c.length === 14 && t.slice(0, 8) === c.slice(0, 8))
}

/**
 * O certificado serve para a forma escolhida? Titular desconhecido (certificado antigo,
 * ainda não lido) é aceito nas duas: o servidor confere ao abrir o .pfx.
 */
export function certificadoServeParaForma(
  forma: FormaTransmissao | null | undefined,
  titularDocumento: string | null | undefined,
  cnpjEmpresa: string | null | undefined
): boolean {
  if (!forma || !titularDocumento) return true
  const proprio = titularEhAEmpresa(titularDocumento, cnpjEmpresa)
  return forma === "proprio" ? proprio : !proprio
}
