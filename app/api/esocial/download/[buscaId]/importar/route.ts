import { assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { importarBusca } from "@/lib/esocial/server/download"

export const runtime = "nodejs"

/** Grava no cadastro os eventos de uma busca já baixada (sem acessar o eSocial de novo). Body: { empresaId } */
export async function POST(req: Request, ctx: { params: Promise<{ buscaId: string }> }) {
  try {
    const user = await requireUser()
    const { buscaId } = await ctx.params
    const body = (await req.json()) as { empresaId?: string }
    await assertCompanyAccess(user, body.empresaId)
    return Response.json(await importarBusca({ buscaId, empresaId: body.empresaId!, userId: user.id }))
  } catch (err) {
    return errorResponse(err)
  }
}
