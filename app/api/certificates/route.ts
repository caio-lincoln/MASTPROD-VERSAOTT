import { withTransaction } from "@/lib/server/db"
import { HttpError, accessibleCompanyIds, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { listarCertificados, nomeDoTitular } from "@/lib/server/certificados"
import { encryptCertificateSecret } from "@/lib/esocial/certificates/secret"
import { loadPfx } from "@/lib/esocial/certificates/pfx"

export const runtime = "nodejs"

/** Certificados das empresas que o usuário acessa, com o titular e as empresas que cada um atende. */
export async function GET() {
  try {
    const user = await requireUser()
    return Response.json({ certificados: await listarCertificados(await accessibleCompanyIds(user)) })
  } catch (err) {
    return errorResponse(err)
  }
}

/**
 * Cadastra o certificado A1 de uma empresa e o torna o padrão dela.
 * Body: { companyId, pfxBase64, password, name? }
 * O .pfx e a senha são guardados cifrados (AES-256-GCM); nada disso volta ao navegador.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { companyId?: string; pfxBase64?: string; password?: string; name?: string }
    await assertCompanyAccess(user, body.companyId)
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
    const encrypted = encryptCertificateSecret({ pfxBase64: body.pfxBase64, password: body.password })

    const certificate = await withTransaction(async (client) => {
      // O mesmo certificado enviado de novo: só volta a ser o padrão (sem duplicar)
      const { rows: [existente] } = await client.query(
        `SELECT c.id, c.name, c.fingerprint, c.valid_from, c.valid_to, c.created_at
           FROM certificates c JOIN company_certificates cc ON cc.certificate_id = c.id
          WHERE cc.company_id = $1 AND c.fingerprint = $2 LIMIT 1`,
        [body.companyId, material.info.fingerprint]
      )
      if (existente) {
        await client.query(
          "UPDATE certificates SET pfx_base64_encrypted = $1, titular_documento = $2, titular_nome = $3 WHERE id = $4",
          [encrypted, material.info.documento, nomeDoTitular(material.info.subject), existente.id]
        )
        await client.query("UPDATE company_certificates SET is_default = (certificate_id = $2) WHERE company_id = $1", [body.companyId, existente.id])
        return existente
      }
      const { rows: [cert] } = await client.query(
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
          material.info.documento,
          nomeDoTitular(material.info.subject),
        ]
      )
      await client.query("UPDATE company_certificates SET is_default = FALSE WHERE company_id = $1", [body.companyId])
      await client.query(
        "INSERT INTO company_certificates (company_id, certificate_id, is_default) VALUES ($1, $2, TRUE)",
        [body.companyId, cert.id]
      )
      return cert
    })

    return Response.json({
      certificate,
      info: {
        subject: material.info.subject,
        issuer: material.info.issuer,
        documento: material.info.documento,
        validTo: material.info.validTo,
      },
    })
  } catch (err) {
    return errorResponse(err)
  }
}
