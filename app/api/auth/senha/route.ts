import { errorResponse, requireUser } from "@/lib/server/access"
import { trocarPropriaSenha } from "@/lib/server/usuarios"

export const runtime = "nodejs"

/** Troca a senha do próprio usuário. Body: { atual, nova } */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json()) as { atual?: string; nova?: string }
    await trocarPropriaSenha(user.id, body.atual ?? "", body.nova ?? "")
    return Response.json({ ok: true })
  } catch (err) {
    return errorResponse(err)
  }
}
