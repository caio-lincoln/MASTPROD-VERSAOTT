import "server-only"
import { query, withTransaction } from "./db"
import { HttpError } from "./access"
import { decryptCertificateSecret } from "@/lib/esocial/certificates/secret"
import { loadPfx } from "@/lib/esocial/certificates/pfx"
import { FORMAS_TRANSMISSAO, certificadoServeParaForma, titularEhAEmpresa, type FormaTransmissao } from "@/lib/esocial/certificates/forma"

/**
 * Certificados e as empresas que cada um atende. O titular de um certificado pode
 * transmitir pelas empresas que lhe deram procuração eletrônica no e-CAC (serviço eSocial).
 */

export interface CertificadoResumo {
  id: string
  name: string
  titular_documento: string | null
  titular_nome: string | null
  valid_from: string | null
  valid_to: string | null
  empresas: { id: string; is_default: boolean }[]
}

/** Nome do titular a partir do subject ("CN=NOME:CNPJ, ..."). */
export function nomeDoTitular(subject: string): string | null {
  const cn = subject.match(/CN=([^,]+)/)?.[1] ?? subject
  return cn.split(":")[0]?.trim() || null
}

/**
 * Certificados ligados às empresas informadas (null = todas). Preenche o titular dos
 * certificados cadastrados antes da migração 010, abrindo o .pfx guardado.
 */
export async function listarCertificados(empresaIds: string[] | null): Promise<CertificadoResumo[]> {
  const rows = await query<CertificadoResumo & { pfx_base64_encrypted: string | null }>(
    `SELECT c.id, c.name, c.titular_documento, c.titular_nome, c.valid_from, c.valid_to, c.pfx_base64_encrypted,
            coalesce(json_agg(json_build_object('id', cc.company_id, 'is_default', cc.is_default))
                     FILTER (WHERE $1::uuid[] IS NULL OR cc.company_id = ANY($1::uuid[])), '[]') AS empresas
       FROM certificates c
       JOIN company_certificates cc ON cc.certificate_id = c.id
      WHERE c.id IN (SELECT certificate_id FROM company_certificates
                      WHERE $1::uuid[] IS NULL OR company_id = ANY($1::uuid[]))
      GROUP BY c.id
      ORDER BY c.valid_to DESC NULLS LAST`,
    [empresaIds]
  )
  for (const r of rows) {
    if (r.titular_documento || !r.pfx_base64_encrypted) continue
    try {
      const { info } = loadPfx(decryptCertificateSecret(r.pfx_base64_encrypted), { allowExpired: true })
      r.titular_documento = info.documento
      r.titular_nome = nomeDoTitular(info.subject)
      await query("UPDATE certificates SET titular_documento = $1, titular_nome = $2 WHERE id = $3", [r.titular_documento, r.titular_nome, r.id])
    } catch {
      // Certificado ilegível (chave trocada, arquivo antigo): fica sem titular
    }
  }
  return rows.map(({ pfx_base64_encrypted: _omit, ...r }) => r)
}

/**
 * Define em quais empresas (dentre as que o usuário acessa) o certificado é usado.
 * Ao ligar, ele passa a ser o padrão da empresa; ao desligar, a empresa volta a usar
 * outro certificado próprio, se tiver. O usuário precisa acessar alguma empresa que já
 * usa o certificado: ninguém "pega" o certificado de outra conta.
 */
export async function definirEmpresasDoCertificado(certificadoId: string, empresaIds: string[], acessiveis: string[] | null) {
  const permitido = (id: string) => acessiveis === null || acessiveis.includes(id)
  const fora = empresaIds.filter((id) => !permitido(id))
  if (fora.length) throw new HttpError(403, "Sem acesso a uma das empresas escolhidas.")

  return withTransaction(async (client) => {
    const { rows: atuais } = await client.query<{ company_id: string; is_default: boolean }>(
      "SELECT company_id, is_default FROM company_certificates WHERE certificate_id = $1",
      [certificadoId]
    )
    if (!atuais.length) throw new HttpError(404, "Certificado não encontrado.")
    if (!atuais.some((a) => permitido(a.company_id))) throw new HttpError(403, "Sem acesso a este certificado.")
    const { rows: existentes } = await client.query<{ id: string; cnpj: string }>("SELECT id, cnpj FROM empresas WHERE id = ANY($1::uuid[])", [empresaIds])
    if (existentes.length !== empresaIds.length) throw new HttpError(400, "Uma das empresas escolhidas não existe mais. Recarregue a página.")

    const { rows: [cert] } = await client.query<{ valid_to: string | null; titular_documento: string | null }>(
      "SELECT valid_to, titular_documento FROM certificates WHERE id = $1",
      [certificadoId]
    )
    const vencido = cert?.valid_to && new Date(cert.valid_to).getTime() <= Date.now()
    const ligadas = new Set(atuais.map((a) => a.company_id))
    const novas = empresaIds.filter((id) => !ligadas.has(id))
    if (vencido && novas.length) throw new HttpError(400, "Este certificado está vencido. Cadastre o novo antes de usá-lo em outras empresas.")

    // Remove só das empresas que o usuário acessa; as demais continuam como estão
    const remover = atuais.map((a) => a.company_id).filter((id) => permitido(id) && !empresaIds.includes(id))
    const restantes = atuais.length - remover.length + novas.length
    if (restantes === 0) throw new HttpError(400, "Deixe o certificado em ao menos uma empresa. Para trocá-lo, cadastre o novo na empresa.")

    if (remover.length) {
      await client.query("DELETE FROM company_certificates WHERE certificate_id = $1 AND company_id = ANY($2::uuid[])", [certificadoId, remover])
    }
    for (const id of novas) {
      await client.query("UPDATE company_certificates SET is_default = FALSE WHERE company_id = $1", [id])
      await client.query("INSERT INTO company_certificates (company_id, certificate_id, is_default) VALUES ($1, $2, TRUE)", [id, certificadoId])
      // A empresa passa a enviar com este certificado: grava a forma correspondente
      if (cert?.titular_documento) {
        await client.query(
          "UPDATE empresas SET esocial_forma_transmissao = $1 WHERE id = $2",
          [titularEhAEmpresa(cert.titular_documento, existentes.find((e) => e.id === id)?.cnpj) ? "proprio" : "procuracao", id]
        )
      }
    }
    return { adicionadas: novas.length, removidas: remover.length }
  })
}

/** Forma de transmissão de cada empresa acessível (null = não escolhida). */
export async function formasDeTransmissao(empresaIds: string[] | null): Promise<Record<string, FormaTransmissao | null>> {
  const rows = await query<{ id: string; esocial_forma_transmissao: FormaTransmissao | null }>(
    "SELECT id, esocial_forma_transmissao FROM empresas WHERE $1::uuid[] IS NULL OR id = ANY($1::uuid[])",
    [empresaIds]
  )
  return Object.fromEntries(rows.map((r) => [r.id, r.esocial_forma_transmissao]))
}

/**
 * Grava a forma de transmissão da empresa. Com certificadoId, vincula esse certificado à
 * empresa e o torna o padrão dela (o certificado precisa servir para a forma e estar
 * ligado a alguma empresa que o usuário acessa).
 */
export async function definirFormaTransmissao(
  empresaId: string,
  forma: FormaTransmissao,
  certificadoId: string | null,
  acessiveis: string[] | null
) {
  if (!FORMAS_TRANSMISSAO.includes(forma)) throw new HttpError(400, "Forma de transmissão inválida.")
  const permitido = (id: string) => acessiveis === null || acessiveis.includes(id)
  if (!permitido(empresaId)) throw new HttpError(403, "Sem acesso a esta empresa.")

  return withTransaction(async (client) => {
    const { rows: [empresa] } = await client.query<{ cnpj: string }>("SELECT cnpj FROM empresas WHERE id = $1 FOR UPDATE", [empresaId])
    if (!empresa) throw new HttpError(404, "Empresa não encontrada.")

    if (certificadoId) {
      const { rows: [cert] } = await client.query<{ titular_documento: string | null; valid_to: string | null }>(
        "SELECT titular_documento, valid_to FROM certificates WHERE id = $1",
        [certificadoId]
      )
      if (!cert) throw new HttpError(404, "Certificado não encontrado.")
      const { rows: ligadas } = await client.query<{ company_id: string }>(
        "SELECT company_id FROM company_certificates WHERE certificate_id = $1",
        [certificadoId]
      )
      if (!ligadas.some((l) => permitido(l.company_id))) throw new HttpError(403, "Sem acesso a este certificado.")
      if (cert.valid_to && new Date(cert.valid_to).getTime() <= Date.now()) {
        throw new HttpError(400, "Este certificado está vencido. Cadastre o novo antes de usá-lo.")
      }
      if (!certificadoServeParaForma(forma, cert.titular_documento, empresa.cnpj)) {
        throw new HttpError(
          400,
          forma === "procuracao"
            ? "Este certificado é da própria empresa. Para procuração eletrônica, escolha o certificado do procurador."
            : "Este certificado é de outro titular. Para usá-lo, escolha procuração eletrônica."
        )
      }
      await client.query("UPDATE company_certificates SET is_default = FALSE WHERE company_id = $1", [empresaId])
      await client.query(
        `INSERT INTO company_certificates (company_id, certificate_id, is_default) VALUES ($1, $2, TRUE)
         ON CONFLICT (company_id, certificate_id) DO UPDATE SET is_default = TRUE`,
        [empresaId, certificadoId]
      )
    } else {
      // Sem certificado escolhido: se o padrão atual não serve para a nova forma,
      // promove um vinculado que sirva (se houver)
      const { rows: vinculados } = await client.query<{ certificate_id: string; is_default: boolean; titular_documento: string | null; valid_to: string | null }>(
        `SELECT cc.certificate_id, cc.is_default, c.titular_documento, c.valid_to
           FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
          WHERE cc.company_id = $1
          ORDER BY c.valid_to DESC NULLS LAST`,
        [empresaId]
      )
      const serve = vinculados.filter((v) => certificadoServeParaForma(forma, v.titular_documento, empresa.cnpj))
      const padrao = vinculados.find((v) => v.is_default)
      if (serve.length && (!padrao || !serve.includes(padrao))) {
        // Em dois passos: o índice "um padrão por empresa" não admite dois padrões nem por um instante
        await client.query("UPDATE company_certificates SET is_default = FALSE WHERE company_id = $1", [empresaId])
        await client.query("UPDATE company_certificates SET is_default = TRUE WHERE company_id = $1 AND certificate_id = $2", [empresaId, serve[0].certificate_id])
      }
    }

    await client.query("UPDATE empresas SET esocial_forma_transmissao = $1 WHERE id = $2", [forma, empresaId])
    return { forma }
  })
}
