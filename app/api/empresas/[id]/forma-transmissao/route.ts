import { HttpError, accessibleCompanyIds, errorResponse, requireUser } from "@/lib/server/access"
import { definirFormaTransmissao } from "@/lib/server/certificados"
import type { FormaTransmissao } from "@/lib/esocial/certificates/forma"

export const runtime = "nodejs"

/**
 * Define como a empresa transmite ao eSocial: com o certificado do próprio órgão ou por
 * procuração eletrônica. Body: { forma: "proprio" | "procuracao", certificadoId? }
 * Com certificadoId, esse certificado (já cadastrado) passa a ser o padrão da empresa.
 */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await ctx.params
    const body = (await req.json()) as { forma?: string; certificadoId?: unknown }
    if (body.certificadoId !== undefined && body.certificadoId !== null && typeof body.certificadoId !== "string") {
      throw new HttpError(400, "Certificado inválido.")
    }
    const resultado = await definirFormaTransmissao(
      id,
      body.forma as FormaTransmissao,
      (body.certificadoId as string | null | undefined) ?? null,
      await accessibleCompanyIds(user)
    )
    return Response.json({ success: true, ...resultado })
  } catch (err) {
    return errorResponse(err)
  }
}
