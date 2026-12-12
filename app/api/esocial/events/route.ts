import { HttpError, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { createS1000Event } from "@/lib/esocial/events/S-1000"
import { ValidationError, createS2240Event, type S2240Input } from "@/lib/esocial/server/s2240"
import { createS2210Event, createS2220Event, createS2221Event } from "@/lib/esocial/server/sst-events"
import { eventoAlvo } from "@/lib/esocial/server/exclusao"

export const runtime = "nodejs"

/**
 * Cria um evento eSocial (XML gerado e validado no servidor, status "pendente").
 * Body: { tipo: "S-1000", empresaId } | { tipo: "S-2240", ...S2240Input }
 *     | { tipo: "S-2220" | "S-2221" | "S-2210", empresaId, funcionarioId, matricula?, dados }
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { tipo?: string; empresaId?: string } & Partial<S2240Input>
    await assertCompanyAccess(user, body.empresaId)

    if (body.tipo === "S-1000") {
      const result = await createS1000Event(body.empresaId!, user.id)
      return Response.json(result, { status: result.success ? 200 : 422 })
    }

    if (body.tipo === "S-2240") {
      const input = body as S2240Input
      // Retificação: substitui um S-2240 já aceito do mesmo trabalhador, com o recibo dele
      if (input.eventoAlvoId) {
        const alvo = await eventoAlvo(input.eventoAlvoId)
        if (alvo.tipo_evento !== "S-2240" || alvo.empresa_id !== input.empresaId || alvo.funcionario_id !== input.funcionarioId) {
          throw new HttpError(400, "A retificação deve ser do mesmo trabalhador e do mesmo tipo de evento.")
        }
        input.indRetif = "2"
        input.nrRecibo = alvo.recibo
      } else {
        input.indRetif = "1"
        input.nrRecibo = null
      }
      const result = await createS2240Event(user.id, input)
      return Response.json({ success: true, eventId: result.evento.id, idEvento: result.evento.id_evento, xml: result.xml })
    }

    if (body.tipo === "S-2220" || body.tipo === "S-2221" || body.tipo === "S-2210") {
      const input = body as any
      const criar = { "S-2220": createS2220Event, "S-2221": createS2221Event, "S-2210": createS2210Event }[body.tipo]
      const result = await criar(user.id, input)
      return Response.json({ success: true, eventId: result.evento.id, idEvento: result.evento.id_evento, xml: result.xml })
    }

    throw new HttpError(400, `Tipo de evento não suportado: ${body.tipo}`)
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ success: false, errors: err.errors }, { status: 422 })
    }
    return errorResponse(err)
  }
}
