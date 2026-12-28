import { errorResponse, HttpError, requireAdmin } from "@/lib/server/access"
import { NOVOS_USUARIOS_BLOQUEADOS } from "@/lib/plataforma"
import { criarUsuario, listarUsuarios } from "@/lib/server/usuarios"

export const runtime = "nodejs"

/** Lista os usuários (somente administradores). */
export async function GET() {
  try {
    await requireAdmin()
    return Response.json({ usuarios: await listarUsuarios() })
  } catch (err) {
    return errorResponse(err)
  }
}

/** Cria um usuário. Body: { email, nome, senha, role: "admin" | "user", empresaIds? } */
export async function POST(req: Request) {
  try {
    await requireAdmin()
    if (NOVOS_USUARIOS_BLOQUEADOS) {
      throw new HttpError(403, "A criação de novos usuários está bloqueada. A plataforma é de uso exclusivo da equipe.")
    }
    const id = await criarUsuario(await req.json())
    return Response.json({ id })
  } catch (err) {
    return errorResponse(err)
  }
}
