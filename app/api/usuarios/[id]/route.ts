import { errorResponse, requireAdmin } from "@/lib/server/access"
import { alterarUsuario } from "@/lib/server/usuarios"

export const runtime = "nodejs"

/** Altera nome, perfil, situação, senha ou empresas de um usuário (somente administradores). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin()
    const { id } = await ctx.params
    await alterarUsuario(admin, id, await req.json())
    return Response.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
