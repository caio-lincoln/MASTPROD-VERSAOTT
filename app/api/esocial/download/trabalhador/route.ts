import { HttpError, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { buscarHistoricoTrabalhador } from "@/lib/esocial/server/download"

export const runtime = "nodejs"

/**
 * Busca no eSocial os eventos de um trabalhador num período (até 31 dias) e devolve a prévia
 * da importação. Usa até 2 dos 10 acessos diários do empregador. Nada é gravado no cadastro.
 * Body: { empresaId, funcionarioId, dtIni?, dtFim? } (datas ISO)
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { empresaId?: string; funcionarioId?: string; dtIni?: string; dtFim?: string }
    await assertCompanyAccess(user, body.empresaId)
    if (!body.funcionarioId) throw new HttpError(400, "Escolha o funcionário.")
    const data = (v?: string) => {
      if (!v) return null
      const d = new Date(v)
      if (Number.isNaN(d.getTime())) throw new HttpError(400, "Data inválida.")
      return d
    }
    const resultado = await buscarHistoricoTrabalhador({
      empresaId: body.empresaId!,
      funcionarioId: body.funcionarioId,
      userId: user.id,
      dtIni: data(body.dtIni),
      dtFim: data(body.dtFim),
    })
    return Response.json(resultado)
  } catch (err) {
    return errorResponse(err)
  }
}
