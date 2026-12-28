import { HttpError, assertCompanyAccess, errorResponse, requireUser } from "@/lib/server/access"
import { alertasEmpresa } from "@/lib/server/alertas"
import { resumoDocumentos } from "@/lib/server/documentos"
import { painelEmpresas } from "@/lib/server/painel"
import type { Contadores } from "@/lib/navegacao"

export const runtime = "nodejs"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Números do menu para uma empresa. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await ctx.params
    if (!UUID.test(id)) throw new HttpError(400, "Empresa inválida.")
    await assertCompanyAccess(user, id)
    const [[e], alertas, docs] = await Promise.all([painelEmpresas([id]), alertasEmpresa(id), resumoDocumentos(id)])
    if (!e) throw new HttpError(404, "Empresa não encontrada.")
    const contadores: Contadores = {
      funcionarios: e.ativos,
      treinamentos: alertas.itens.filter((i) => i.categoria === "treinamento").length,
      epis: alertas.itens.filter((i) => i.categoria === "epi_ca" || i.categoria === "epi_estoque").length,
      prontos: e.prontos,
      aguardando: e.aguardando,
      com_erro: e.com_erro,
      sem_s2240: e.sem_s2240,
      documentos: docs.filter((d) => d.situacao === "vencido" || d.situacao === "vencendo").length,
    }
    return Response.json({ contadores })
  } catch (err) {
    return errorResponse(err)
  }
}
