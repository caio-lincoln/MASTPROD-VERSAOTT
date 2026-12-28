import { query } from "@/lib/server/db"
import { accessibleCompanyIds, errorResponse, requireUser } from "@/lib/server/access"

export const runtime = "nodejs"

/** Empresas que o usuário pode acessar (para o seletor de empresa). */
export async function GET() {
  try {
    const user = await requireUser()
    const ids = await accessibleCompanyIds(user)
    const empresas = await query<{ id: string; razao_social: string; cnpj: string }>(
      `SELECT id, razao_social, cnpj FROM empresas
        WHERE $1::uuid[] IS NULL OR id = ANY($1::uuid[])
        ORDER BY razao_social`,
      [ids]
    )
    return Response.json({ empresas })
  } catch (err) {
    return errorResponse(err)
  }
}
