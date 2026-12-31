import { assertCompanyAccess, errorResponse, HttpError, requireUser } from "@/lib/server/access"
import { contextoImportacao, gravarImportacao } from "@/lib/server/importacao-pgr"
import { lerPgr } from "@/lib/importacao/pgr"

export const runtime = "nodejs"

/** GET ?empresaId=...: o que a empresa já tem cadastrado, para comparar na revisão. */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const empresaId = new URL(req.url).searchParams.get("empresaId") ?? ""
    await assertCompanyAccess(user, empresaId)
    return Response.json(await contextoImportacao(empresaId))
  } catch (err) {
    return errorResponse(err)
  }
}

/** POST { empresaId, dados }: grava o PGR revisado (tudo ou nada). */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { empresaId: string; dados: unknown }
    await assertCompanyAccess(user, body.empresaId)
    const { dados, erros } = lerPgr(body.dados)
    if (!dados) throw new HttpError(422, erros.join("\n"))
    return Response.json(await gravarImportacao(user.id, body.empresaId, dados))
  } catch (err) {
    return errorResponse(err)
  }
}
