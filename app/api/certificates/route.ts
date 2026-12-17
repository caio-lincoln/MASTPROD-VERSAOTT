import { withTransaction } from "@/lib/server/db"
import { HttpError, accessibleCompanyIds, errorResponse, requireUser } from "@/lib/server/access"
import { formasDeTransmissao, listarCertificados, nomeDoTitular } from "@/lib/server/certificados"
import { FORMAS_TRANSMISSAO, titularEhAEmpresa, type FormaTransmissao } from "@/lib/esocial/certificates/forma"
import { encryptCertificateSecret } from "@/lib/esocial/certificates/secret"
import { loadPfx } from "@/lib/esocial/certificates/pfx"

export const runtime = "nodejs"

/**
 * Certificados das empresas que o usuário acessa, com o titular e as empresas que cada um
 * atende, e a forma de transmissão de cada empresa (próprio órgão ou procuração).
 */
export async function GET() {
  try {
    const user = await requireUser()
    const ids = await accessibleCompanyIds(user)
    const [certificados, formas] = await Promise.all([listarCertificados(ids), formasDeTransmissao(ids)])
    return Response.json({ certificados, formas })
  } catch (err) {
    return errorResponse(err)
  }
}

/**
 * Cadastra um certificado A1 e o torna o padrão das empresas informadas.
 * Body: { companyId | empresaIds[], pfxBase64, password, name?, forma? }
 * - forma "proprio": o certificado do próprio órgão; o titular precisa ser a empresa.
 * - forma "procuracao": o certificado do procurador, para uma ou várias empresas que lhe
 *   deram procuração eletrônica no e-CAC.
 * Cada empresa fica com a forma que corresponde ao titular do certificado.
 * O .pfx e a senha são guardados cifrados (AES-256-GCM); nada disso volta ao navegador.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as {
      companyId?: string
      empresaIds?: unknown
      pfxBase64?: string
      password?: string
      name?: string
      forma?: string
    }
    const ids = Array.isArray(body.empresaIds)
      ? [...new Set(body.empresaIds.filter((v): v is string => typeof v === "string"))]
      : body.companyId
        ? [body.companyId]
        : []
    if (!ids.length) throw new HttpError(400, "Escolha ao menos uma empresa.")
    const acessiveis = await accessibleCompanyIds(user)
    if (acessiveis && ids.some((id) => !acessiveis.includes(id))) throw new HttpError(403, "Sem acesso a uma das empresas escolhidas.")
    const forma = body.forma as FormaTransmissao | undefined
    if (forma !== undefined && !FORMAS_TRANSMISSAO.includes(forma)) throw new HttpError(400, "Forma de transmissão inválida.")
    if (!body.pfxBase64 || !body.password) {
      throw new HttpError(400, "Envie o arquivo do certificado (.pfx ou .p12) e a senha.")
    }

    let material
    try {
      material = loadPfx({ pfxBase64: body.pfxBase64, password: body.password })
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : "Certificado inválido")
    }
    const agora = Date.now()
    if (new Date(material.info.validTo).getTime() <= agora) {
      throw new HttpError(400, `Este certificado venceu em ${new Date(material.info.validTo).toLocaleDateString("pt-BR")}. Use o certificado atualizado.`)
    }
    if (new Date(material.info.validFrom).getTime() > agora) {
      throw new HttpError(400, `Este certificado só passa a valer em ${new Date(material.info.validFrom).toLocaleDateString("pt-BR")}.`)
    }
    const titularDoc = material.info.documento
    const titularNome = nomeDoTitular(material.info.subject)
    const encrypted = encryptCertificateSecret({ pfxBase64: body.pfxBase64, password: body.password })

    const certificate = await withTransaction(async (client) => {
      const { rows: empresas } = await client.query<{ id: string; cnpj: string; razao_social: string }>(
        "SELECT id, cnpj, razao_social FROM empresas WHERE id = ANY($1::uuid[])",
        [ids]
      )
      if (empresas.length !== ids.length) throw new HttpError(400, "Uma das empresas escolhidas não existe mais. Recarregue a página.")
      const quem = titularNome ? `${titularNome}${titularDoc ? ` (${titularDoc})` : ""}` : titularDoc ?? "outro titular"
      if (forma === "proprio") {
        const outra = empresas.find((e) => !titularEhAEmpresa(titularDoc, e.cnpj))
        if (outra) {
          throw new HttpError(
            400,
            `Este certificado é de ${quem}, não de ${outra.razao_social}. Para enviar com o certificado do próprio órgão, use o A1 emitido para o CNPJ dele; ou escolha procuração eletrônica.`
          )
        }
      }
      if (forma === "procuracao" && empresas.every((e) => titularEhAEmpresa(titularDoc, e.cnpj))) {
        throw new HttpError(400, "Este certificado é da própria empresa. Cadastre-o como certificado do próprio órgão.")
      }

      // O mesmo certificado enviado de novo (por esta conta): atualiza e reaproveita, sem duplicar
      const { rows: [existente] } = await client.query(
        `SELECT c.id, c.name, c.fingerprint, c.valid_from, c.valid_to, c.created_at
           FROM certificates c
          WHERE c.fingerprint = $1
            AND EXISTS (SELECT 1 FROM company_certificates cc
                         WHERE cc.certificate_id = c.id AND ($2::uuid[] IS NULL OR cc.company_id = ANY($2::uuid[])))
          ORDER BY c.created_at DESC LIMIT 1`,
        [material.info.fingerprint, acessiveis]
      )
      let cert = existente
      if (existente) {
        await client.query(
          "UPDATE certificates SET pfx_base64_encrypted = $1, titular_documento = $2, titular_nome = $3 WHERE id = $4",
          [encrypted, titularDoc, titularNome, existente.id]
        )
      } else {
        const { rows: [novo] } = await client.query(
          `INSERT INTO certificates (name, pfx_base64_encrypted, fingerprint, valid_from, valid_to, created_by, titular_documento, titular_nome)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, name, fingerprint, valid_from, valid_to, created_at`,
          [
            body.name || material.info.subject,
            encrypted,
            material.info.fingerprint,
            material.info.validFrom,
            material.info.validTo,
            user.id,
            titularDoc,
            titularNome,
          ]
        )
        cert = novo
      }
      for (const e of empresas) {
        await client.query("UPDATE company_certificates SET is_default = FALSE WHERE company_id = $1", [e.id])
        await client.query(
          `INSERT INTO company_certificates (company_id, certificate_id, is_default) VALUES ($1, $2, TRUE)
           ON CONFLICT (company_id, certificate_id) DO UPDATE SET is_default = TRUE`,
          [e.id, cert.id]
        )
        // A empresa passa a enviar com este certificado: a forma acompanha o titular
        if (titularDoc) {
          await client.query("UPDATE empresas SET esocial_forma_transmissao = $1 WHERE id = $2", [
            titularEhAEmpresa(titularDoc, e.cnpj) ? "proprio" : "procuracao",
            e.id,
          ])
        }
      }
      return cert
    })

    return Response.json({
      certificate,
      info: {
        subject: material.info.subject,
        issuer: material.info.issuer,
        documento: titularDoc,
        titularNome,
        validTo: material.info.validTo,
      },
    })
  } catch (err) {
    return errorResponse(err)
  }
}
