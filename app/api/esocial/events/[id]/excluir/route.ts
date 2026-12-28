import { queryOne } from "@/lib/server/db"
import { HttpError, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { criarExclusao } from "@/lib/esocial/server/exclusao"
import { ValidationError } from "@/lib/esocial/server/s2240"

export const runtime = "nodejs"

/** Gera o S-3000 que exclui no eSocial um evento já aceito (fica pronto para enviar). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await ctx.params
    const ev = await queryOne<{ empresa_id: string }>("SELECT empresa_id FROM esocial_eventos WHERE id = $1", [id])
    if (!ev) throw new HttpError(404, "Evento não encontrado.")
    await assertCompanyAccess(user, ev.empresa_id)
    const exclusao = await criarExclusao(user.id, id)
    return Response.json({ success: true, eventId: exclusao.id })
  } catch (err) {
    if (err instanceof ValidationError) return Response.json({ success: false, errors: err.errors }, { status: 422 })
    return errorResponse(err)
  }
}
