import type React from "react"
import { notFound, redirect } from "next/navigation"
import { queryOne } from "@/lib/server/db"
import { HttpError, assertCompanyAccess, requireUser } from "@/lib/server/access"
import { AppShell } from "@/components/app-shell"

export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Área de uma empresa: o servidor confere a sessão e o acesso do usuário a esta empresa
 * antes de renderizar qualquer tela. As consultas feitas nas telas daqui ficam presas a ela.
 */
export default async function EmpresaLayout({ children, params }: { children: React.ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  if (!UUID.test(empresaId)) notFound()

  let user
  try {
    user = await requireUser()
  } catch {
    redirect("/login")
  }
  try {
    await assertCompanyAccess(user, empresaId)
  } catch (err) {
    if (err instanceof HttpError) notFound()
    throw err
  }
  const empresa = await queryOne<{ id: string; razao_social: string; cnpj: string }>(
    "SELECT id, razao_social, cnpj FROM empresas WHERE id = $1",
    [empresaId]
  )
  if (!empresa) notFound()

  return <AppShell empresa={empresa}>{children}</AppShell>
}
