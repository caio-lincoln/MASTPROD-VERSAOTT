import { assertCompanyAccess, errorResponse, HttpError, requireUser } from "@/lib/server/access"
import { carregarDocumento, excluirRascunho, salvarDocumento, type DocumentoInput } from "@/lib/server/documentos"

export const runtime = "nodejs"

async function documentoDoUsuario(id: string) {
  const user = await requireUser()
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "Documento não encontrado.")
  const doc = await carregarDocumento(id)
  if (!doc) throw new HttpError(404, "Documento não encontrado.")
  await assertCompanyAccess(user, doc.empresa_id)
  return doc
}

/** PUT: salva o rascunho; com { emitir: true }, emite a versão. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const doc = await documentoDoUsuario((await params).id)
    return Response.json(await salvarDocumento(doc, (await req.json()) as DocumentoInput))
  } catch (err) {
    return errorResponse(err)
  }
}

/** DELETE: exclui um rascunho. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const doc = await documentoDoUsuario((await params).id)
    await excluirRascunho(doc)
    return Response.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
