import { assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { situacaoDaCota } from "@/lib/esocial/server/download"

export const runtime = "nodejs"

/** Cota da busca no eSocial para a empresa: acessos usados hoje, bloqueio dos dias 1 a 7 e ambiente. */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const empresaId = new URL(req.url).searchParams.get("empresaId")
    await assertCompanyAccess(user, empresaId)
    return Response.json(await situacaoDaCota(empresaId!))
  } catch (err) {
    return errorResponse(err)
  }
}
