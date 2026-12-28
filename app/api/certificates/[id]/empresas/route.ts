import { HttpError, accessibleCompanyIds, errorResponse, requireUser } from "@/lib/server/access"
import { definirEmpresasDoCertificado } from "@/lib/server/certificados"

export const runtime = "nodejs"

/**
 * Define as empresas que usam o certificado (procuração eletrônica).
 * Body: { empresaIds: string[] } — lista completa, dentre as empresas que o usuário acessa.
 */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await ctx.params
    const body = (await req.json()) as { empresaIds?: unknown }
    if (!Array.isArray(body.empresaIds) || !body.empresaIds.every((v) => typeof v === "string")) {
      throw new HttpError(400, "Informe a lista de empresas.")
    }
    const resultado = await definirEmpresasDoCertificado(id, [...new Set(body.empresaIds as string[])], await accessibleCompanyIds(user))
    return Response.json({ success: true, ...resultado })
  } catch (err) {
    return errorResponse(err)
  }
}
