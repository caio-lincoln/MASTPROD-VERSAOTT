import { assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { criarDocumento, listarVersoes } from "@/lib/server/documentos"

export const runtime = "nodejs"

/** GET ?empresaId=...&tipo=...: versões do documento, da mais nova para a mais antiga. */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const empresaId = url.searchParams.get("empresaId") ?? ""
    await assertCompanyAccess(user, empresaId)
    return Response.json(await listarVersoes(empresaId, url.searchParams.get("tipo") ?? ""))
  } catch (err) {
    return errorResponse(err)
  }
}

/** POST { empresaId, tipo }: novo rascunho (a partir da última versão ou do modelo). */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { empresaId: string; tipo: string }
    await assertCompanyAccess(user, body.empresaId)
    return Response.json(await criarDocumento(user.id, body.empresaId, body.tipo))
  } catch (err) {
    return errorResponse(err)
  }
}
