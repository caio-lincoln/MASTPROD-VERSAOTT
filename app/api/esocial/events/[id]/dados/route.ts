import { queryOne } from "@/lib/server/db"
import { HttpError, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { exposicaoComoModelo } from "@/lib/esocial/server/s2240-batch"
import { eventoAlvo } from "@/lib/esocial/server/exclusao"

export const runtime = "nodejs"

/** Dados de um S-2240 aceito, para abrir o formulário de retificação já preenchido. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await ctx.params
    const ev = await queryOne<{ empresa_id: string; tipo_evento: string; referencia_id: string | null }>(
      "SELECT empresa_id, tipo_evento, referencia_id FROM esocial_eventos WHERE id = $1",
      [id]
    )
    if (!ev) throw new HttpError(404, "Evento não encontrado.")
    await assertCompanyAccess(user, ev.empresa_id)
    if (ev.tipo_evento !== "S-2240") throw new HttpError(400, "Retificação pelo formulário disponível para o S-2240.")
    if (!ev.referencia_id) throw new HttpError(404, "Evento sem os dados de origem.")
    const alvo = await eventoAlvo(id)

    const x = await queryOne<{ funcionario_id: string; matricula: string | null; dt_ini: string; dt_fim: string | null }>(
      `SELECT x.funcionario_id, COALESCE(x.matricula, f.matricula_esocial) AS matricula,
              x.dt_ini_condicao::text AS dt_ini, x.dt_fim_condicao::text AS dt_fim
         FROM exposicoes_trabalhador x JOIN funcionarios f ON f.id = x.funcionario_id WHERE x.id = $1`,
      [ev.referencia_id]
    )
    if (!x) throw new HttpError(404, "Dados de origem não encontrados.")
    const base = await exposicaoComoModelo(ev.referencia_id, ev.empresa_id)
    return Response.json({
      eventoId: id,
      recibo: alvo.recibo,
      empresaId: ev.empresa_id,
      funcionarioId: x.funcionario_id,
      matricula: x.matricula,
      dtIniCondicao: x.dt_ini,
      dtFimCondicao: x.dt_fim,
      ...base,
    })
  } catch (err) {
    return errorResponse(err)
  }
}
