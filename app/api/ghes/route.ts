import { assertCompanyAccess, errorResponse, HttpError, requireUser } from "@/lib/server/access"
import { query } from "@/lib/server/db"
import { cargosDaEmpresa, excluirGhe, listarGhes, salvarGhe, type GheInput } from "@/lib/server/ghe"
import { exposicaoComoModelo, listarPendentes } from "@/lib/esocial/server/s2240-batch"

export const runtime = "nodejs"

/**
 * GET ?empresaId=...: GHEs, cargos, ambientes, responsáveis e S-2240 que podem servir de base.
 * GET ?empresaId=...&exposicaoId=...: dados de um S-2240 existente para copiar para um GHE.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const empresaId = url.searchParams.get("empresaId") ?? ""
    await assertCompanyAccess(user, empresaId)

    const exposicaoId = url.searchParams.get("exposicaoId")
    if (exposicaoId) return Response.json(await exposicaoComoModelo(exposicaoId, empresaId))

    const [ghes, cargos, { modelos }, ambientes, responsaveis] = await Promise.all([
      listarGhes(empresaId),
      cargosDaEmpresa(empresaId),
      listarPendentes(empresaId),
      query("SELECT id, nome, dsc_setor, ativo FROM ambientes_trabalho WHERE empresa_id = $1 ORDER BY nome", [empresaId]),
      query(
        "SELECT id, nome, cpf, ide_oc, nr_oc, uf_oc, ativo FROM responsaveis_registros_ambientais WHERE empresa_id = $1 ORDER BY nome",
        [empresaId]
      ),
    ])
    return Response.json({ ghes, cargos, modelos, ambientes, responsaveis })
  } catch (err) {
    return errorResponse(err)
  }
}

/** POST { empresaId, ghe }: cria ou atualiza (com ghe.id). */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { empresaId: string; ghe: GheInput }
    await assertCompanyAccess(user, body.empresaId)
    if (!body.ghe || typeof body.ghe !== "object") throw new HttpError(400, "GHE não informado.")
    return Response.json(await salvarGhe(body.empresaId, body.ghe))
  } catch (err) {
    return errorResponse(err)
  }
}

/** DELETE ?empresaId=...&id=... */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const empresaId = url.searchParams.get("empresaId") ?? ""
    await assertCompanyAccess(user, empresaId)
    await excluirGhe(empresaId, url.searchParams.get("id") ?? "")
    return Response.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
