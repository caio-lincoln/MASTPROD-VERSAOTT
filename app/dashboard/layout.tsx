import type React from "react"
import { AppShell } from "@/components/app-shell"

/** Telas gerais (todas as empresas, cadastro de empresas, configurações, ajuda). */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}
